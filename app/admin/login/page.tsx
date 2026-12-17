import LoginForm from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ denied?: string; expired?: string }> }) {
  const { denied, expired } = await searchParams;
  return <LoginForm denied={Boolean(denied)} expired={Boolean(expired)} />;
}
