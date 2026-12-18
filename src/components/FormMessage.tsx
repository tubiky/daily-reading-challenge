export default function FormMessage({ state }: { state: { error?: string; ok?: string } | undefined | null }) {
  if (!state) return null;
  if (state.error) return <div className="msg error" role="alert">{state.error}</div>;
  if (state.ok) return <div className="msg ok" role="status">{state.ok}</div>;
  return null;
}
