// Package server wires the MazeCD route table.
package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/netip"
	"strings"

	"github.com/amaze-labs/MazeCD/internal/argocd"
	"github.com/amaze-labs/MazeCD/internal/auth"
)

// Options are the dependencies of the HTTP handler.
type Options struct {
	Registry     *argocd.Registry
	Sessions     *auth.Sessions
	PasswordHash string
	Version      string
	Static       http.Handler
	// TrustedProxies are the networks whose X-Forwarded-For is believed.
	TrustedProxies []netip.Prefix
	// Stopping is cancelled when the process begins to shut down. Optional.
	Stopping context.Context
}

// New builds the complete handler: API under /api, PWA everywhere else.
func New(opts Options) http.Handler {
	api := http.NewServeMux()

	api.HandleFunc("GET /api/version", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]string{"version": opts.Version})
	})

	auth.NewHandler(opts.PasswordHash, opts.Sessions, opts.TrustedProxies).Mount(api)

	require := opts.Sessions.Require

	api.Handle("GET /api/instances", require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, opts.Registry.Instances(r.Context()))
	})))

	api.Handle("GET /api/apps", require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, opts.Registry.Apps(r.Context()))
	})))

	// Everything else ArgoCD exposes goes through the proxy.
	api.Handle("/api/i/{instance}/{rest...}", require(endStreams(opts.Stopping, opts.Registry.ProxyHandler())))

	root := http.NewServeMux()
	root.Handle("/api/", noStore(api))
	root.Handle("/", opts.Static)
	return root
}

// endStreams cancels the responses that never end on their own once stopping is
// done. A graceful shutdown waits for every open response, and an open client
// holds one watch stream per instance: without this every shutdown would sit
// out its whole timeout and then fail. Ordinary requests -- a sync somebody has
// just pressed -- are left to finish.
func endStreams(stopping context.Context, next http.Handler) http.Handler {
	if stopping == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.PathValue("rest"), "stream/") && r.URL.Query().Get("follow") != "true" {
			next.ServeHTTP(w, r)
			return
		}
		ctx, cancel := context.WithCancel(r.Context())
		defer cancel()
		defer context.AfterFunc(stopping, cancel)()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// noStore guarantees no ArgoCD state is ever cached by a browser or proxy.
func noStore(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
