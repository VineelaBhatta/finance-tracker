import { useAuth } from '../hooks/useAuth'
import { useDemoStatus } from '../hooks/useDemoStatus'
import AuthForm from '../components/AuthForm'

export default function RegisterPage() {
  const { register, startDemo } = useAuth()
  const demoEnabled = useDemoStatus()
  return <AuthForm mode="register" onSubmit={register} onDemo={demoEnabled ? startDemo : undefined} />
}
