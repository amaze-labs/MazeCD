package auth

import (
	"encoding/json"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

// Handler serves the application login endpoints.
type Handler struct {
	passwordHash   string
	sessions       *Sessions
	limiter        *Limiter
	trustedProxies []netip.Prefix
}

// NewHandler builds the auth endpoints for the single application password.
// trustedProxies are the networks whose X-Forwarded-For is believed.
func NewHandler(passwordHash string, sessions *Sessions, trustedProxies []netip.Prefix) *Handler {
	return &Handler{
		passwordHash:   passwordHash,
		sessions:       sessions,
		limiter:        NewLimiter(5, 15*time.Minute),
		trustedProxies: trustedProxies,
	}
}

// Mount registers the auth routes.
func (h *Handler) Mount(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/auth/login", h.login)
	mux.HandleFunc("POST /api/auth/logout", h.logout)
	mux.Handle("GET /api/auth/me", h.sessions.Require(http.HandlerFunc(h.me)))
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	client := clientIP(r, h.trustedProxies)
	if !h.limiter.Allow(client, time.Now()) {
		http.Error(w, "too many attempts, try again later", http.StatusTooManyRequests)
		return
	}
	var body struct{ Password string }
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&body); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	if !VerifyPassword(h.passwordHash, body.Password) {
		http.Error(w, "invalid password", http.StatusUnauthorized)
		return
	}
	h.limiter.Forget(client)
	tok, exp := h.sessions.Issue(time.Now())
	h.sessions.SetCookie(w, tok, exp)
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	h.sessions.ClearCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) me(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, map[string]bool{"authenticated": true})
}

// clientIP identifies the caller for rate limiting.
//
// X-Forwarded-For is read only when the connection comes from a trusted proxy,
// and only its last entry: that is the address the proxy itself saw, and the
// one part of the header a client cannot write. Walking further left past
// "trusted" entries would believe the client as soon as the proxy sees it
// through a NAT inside a trusted network. Behind a chain of proxies this
// limits by the outermost address the last one saw, which errs on the strict
// side.
func clientIP(r *http.Request, trusted []netip.Prefix) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	addr, err := netip.ParseAddr(host)
	if err != nil || !contains(trusted, addr) {
		return host
	}
	last := strings.Join(r.Header.Values("X-Forwarded-For"), ",")
	last = last[strings.LastIndex(last, ",")+1:]
	if hop, err := netip.ParseAddr(strings.TrimSpace(last)); err == nil {
		addr = hop
	}
	return addr.Unmap().String()
}

func contains(prefixes []netip.Prefix, addr netip.Addr) bool {
	for _, p := range prefixes {
		if p.Contains(addr.Unmap()) {
			return true
		}
	}
	return false
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
