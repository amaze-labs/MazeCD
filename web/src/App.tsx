import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { Login } from './screens/Login'
import { Shell } from './components/Shell'
import { Apps } from './screens/Apps'
import { AppDetailScreen } from './screens/AppDetail'
import { Settings } from './screens/Settings'
import { Attention } from './screens/Attention'
import { Activity } from './screens/Activity'
import { AutoUpdate } from './components/AutoUpdate'
import { Toasts } from './components/Toasts'

function Routed() {
  const { authenticated, unreachable } = useAuth()
  if (authenticated === undefined) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center text-[15px] text-muted"
        role="status"
      >
        {unreachable ? (
          <>
            <p className="text-text">MazeCD is not answering. Trying again…</p>
            <p className="t-mono text-[11.5px] text-dim">{unreachable}</p>
          </>
        ) : (
          '…'
        )}
      </div>
    )
  }
  if (!authenticated) return <Login />
  return (
    <>
      <Shell>
        <Routes>
          <Route path="/" element={<Apps />} />
          <Route path="/apps/:instance/:namespace/:name" element={<AppDetailScreen />} />
          {/* Links from before the namespace was part of the address. */}
          <Route path="/apps/:instance/:name" element={<AppDetailScreen />} />
          <Route path="/attention" element={<Attention />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
      <Toasts />
      <AutoUpdate />
    </>
  )
}

export function App() {
  return (
    <AuthProvider>
      <Routed />
    </AuthProvider>
  )
}
