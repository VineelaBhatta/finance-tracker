import { useAuth } from '../hooks/useAuth'
import AuthForm from '../components/AuthForm'

export default function RegisterPage() {
  const { register } = useAuth()
  return <AuthForm mode="register" onSubmit={register} />
}
