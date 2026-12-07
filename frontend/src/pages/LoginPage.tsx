import { useAuth } from '../hooks/useAuth'
import AuthForm from '../components/AuthForm'

export default function LoginPage() {
  const { login } = useAuth()
  return <AuthForm mode="login" onSubmit={login} />
}
