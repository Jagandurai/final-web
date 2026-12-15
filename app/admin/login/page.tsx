import LoginForm from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  return <LoginForm denied={Boolean((await searchParams).denied)} />;
}
