import Link from "next/link";

export default function NotFoundMessage({ href = "/", back = "Back to home" }: { href?: string; back?: string }) {
  return (
    <div className="wrap grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <p className="font-display text-7xl font-bold text-gradient">404</p>
        <h1 className="mt-3 font-display text-3xl font-bold">Respawn point not found</h1>
        <p className="mt-2 text-mist">The page you are looking for does not exist or has moved.</p>
        <Link href={href} className="btn btn-primary mt-6">
          {back}
        </Link>
      </div>
    </div>
  );
}
