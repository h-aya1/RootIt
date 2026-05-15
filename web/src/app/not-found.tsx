import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-bg-dark flex items-center justify-center">
      <div className="text-center">
        <p className="font-mono text-text-secondary-dark text-sm mb-2">404</p>
        <p className="text-text-primary-dark font-medium mb-4">Page not found</p>
        <Link href="/" className="text-sm text-accent hover:underline">
          Go home →
        </Link>
      </div>
    </div>
  );
}
