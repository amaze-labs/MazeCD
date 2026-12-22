package auth

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func testHandler(t *testing.T) (*http.ServeMux, string) {
	t.Helper()
	// The cheapest cost: under -race a real one takes seconds per comparison, and
	// what these tests check is the handler around it.
	h, err := bcrypt.GenerateFromPassword([]byte("hunter2"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	hash := string(h)
	mux := http.NewServeMux()
	NewHandler(hash, testSessions(t), nil).Mount(mux)
	return mux, hash
}

func post(t *testing.T, mux *http.ServeMux, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest("POST", path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.RemoteAddr = "1.2.3.4:5555"
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestLoginSuccessSetsCookie(t *testing.T) {
	mux, _ := testHandler(t)
	rec := post(t, mux, "/api/auth/login", `{"password":"hunter2"}`)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if !strings.Contains(rec.Header().Get("Set-Cookie"), CookieName+"=") {
		t.Errorf("no session cookie set: %q", rec.Header().Get("Set-Cookie"))
	}
}

func TestLoginWrongPassword(t *testing.T) {
	mux, _ := testHandler(t)
	rec := post(t, mux, "/api/auth/login", `{"password":"nope"}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
	if rec.Header().Get("Set-Cookie") != "" {
		t.Error("a cookie was set on a failed login")
	}
}

func TestLoginRateLimited(t *testing.T) {
	mux, _ := testHandler(t)
	for i := 0; i < 5; i++ {
		post(t, mux, "/api/auth/login", `{"password":"nope"}`)
	}
	rec := post(t, mux, "/api/auth/login", `{"password":"hunter2"}`)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429 after five failures", rec.Code)
	}
}

func TestMeRequiresSession(t *testing.T) {
	mux, _ := testHandler(t)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/auth/me", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Errorf("status = %d, want 401", rec.Code)
	}
}

func TestLogoutClearsCookie(t *testing.T) {
	mux, _ := testHandler(t)
	rec := post(t, mux, "/api/auth/logout", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if !strings.Contains(rec.Header().Get("Set-Cookie"), "Max-Age=0") {
		t.Errorf("cookie not cleared: %q", rec.Header().Get("Set-Cookie"))
	}
}

func TestSuccessfulLoginsAreNotCountedAsAttempts(t *testing.T) {
	mux, _ := testHandler(t)
	for i := 0; i < 6; i++ {
		if rec := post(t, mux, "/api/auth/login", `{"password":"hunter2"}`); rec.Code != http.StatusNoContent {
			t.Fatalf("login %d: status = %d, want 204", i+1, rec.Code)
		}
	}
}

func TestClientIP(t *testing.T) {
	trusted := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	for _, tc := range []struct {
		name, remote, forwarded, want string
		trusted                       []netip.Prefix
	}{
		{"header ignored when no proxy is trusted", "10.0.0.1:1", "203.0.113.7", "10.0.0.1", nil},
		{"header ignored from an untrusted peer", "198.51.100.9:1", "203.0.113.7", "198.51.100.9", trusted},
		{"client behind a trusted proxy", "10.0.0.1:1", "203.0.113.7", "203.0.113.7", trusted},
		{"forged entries on the left are not believed", "10.0.0.1:1", "1.1.1.1, 203.0.113.7", "203.0.113.7", trusted},
		{"nor when the proxy saw a trusted address", "10.0.0.1:1", "1.1.1.1, 10.0.0.2", "10.0.0.2", trusted},
		{"client inside the trusted network", "10.0.0.1:1", "10.9.9.9", "10.9.9.9", trusted},
		{"no header", "10.0.0.1:1", "", "10.0.0.1", trusted},
		{"garbage header", "10.0.0.1:1", "nope", "10.0.0.1", trusted},
		{"IPv4-mapped peer", "[::ffff:10.0.0.1]:1", "203.0.113.7", "203.0.113.7", trusted},
	} {
		r := httptest.NewRequest("POST", "/", nil)
		r.RemoteAddr = tc.remote
		if tc.forwarded != "" {
			r.Header.Set("X-Forwarded-For", tc.forwarded)
		}
		if got := clientIP(r, tc.trusted); got != tc.want {
			t.Errorf("%s: clientIP = %q, want %q", tc.name, got, tc.want)
		}
	}
}
