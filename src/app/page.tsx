// src/app/page.tsx

// You must import the client component if you haven't already
import EdiValidatorForm from "@/components/EdiValidatorForm";

export default function HomePage() {
  return (
    <main style={{ padding: '2rem' }}>
      <EdiValidatorForm />
    </main>
  );
}