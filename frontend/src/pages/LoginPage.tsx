import { useAuth } from '../hooks/useAuth'
import { useDemoStatus } from '../hooks/useDemoStatus'
import AuthForm from '../components/AuthForm'

export default function LoginPage() {
  const { login, startDemo } = useAuth()
  const demoEnabled = useDemoStatus()
  return <AuthForm mode="login" onSubmit={login} onDemo={demoEnabled ? startDemo : undefined} />
}
