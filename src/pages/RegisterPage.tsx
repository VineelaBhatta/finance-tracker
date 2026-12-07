import { useAuth } from '../auth/auth-context'
import AuthForm from './AuthForm'

export default function RegisterPage() {
  const { register } = useAuth()
  return <AuthForm mode="register" onSubmit={register} />
}
