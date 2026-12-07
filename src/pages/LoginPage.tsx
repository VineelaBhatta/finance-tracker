import { useAuth } from '../auth/auth-context'
import AuthForm from './AuthForm'

export default function LoginPage() {
  const { login } = useAuth()
  return <AuthForm mode="login" onSubmit={login} />
}
