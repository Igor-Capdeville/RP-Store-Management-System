import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "NONE") {
    redirect("/awaiting-access");
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-leather border-r-4 border-leather-dark shadow-western p-6 flex flex-col sticky top-0 md:h-screen overflow-y-auto">
        <div className="mb-10 text-center border-b-2 border-leather-light pb-4">
          <h1 className="text-3xl font-rye text-parchment mb-2">Blacksmith</h1>
          <p className="text-parchment-dark font-typewriter text-sm tracking-widest uppercase">
            Store Management
          </p>
        </div>

        <nav className="flex-1 space-y-4">
          <Link href="/orders" className="block w-full py-3 px-4 font-rye text-parchment text-xl hover:bg-leather-light border border-transparent hover:border-parchment-dark transition-all text-center">
            Register / Orders
          </Link>
          <Link href="/inventory" className="block w-full py-3 px-4 font-rye text-parchment text-xl hover:bg-leather-light border border-transparent hover:border-parchment-dark transition-all text-center">
            Stock / Inventory
          </Link>
          {(session.user.role === "MANAGER" || session.user.role === "ADMIN") && (
            <Link href="/admin" className="block w-full py-3 px-4 font-rye text-rust hover:text-red-300 hover:bg-leather-light border border-transparent hover:border-rust transition-all text-center mt-8">
              Admin Office
            </Link>
          )}
        </nav>

        <div className="mt-auto pt-6 border-t border-leather-light">
          <p className="font-typewriter text-sm text-parchment-dark">Logged in as:</p>
          <p className="font-rye text-lg text-parchment truncate" title={session.user.email}>{session.user.email}</p>
          <p className="font-typewriter text-xs text-rust font-bold mt-1 uppercase">[{session.user.role}]</p>
          <form
            action={async () => {
              "use server";
              const { signOut } = await import("@/lib/auth");
              await signOut({ redirectTo: "/login" });
            }}
            className="mt-4"
          >
            <button className="w-full btn-western text-sm py-1">Clock Out</button>
          </form>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-6 md:p-10 mx-auto w-full">
        <div className="bg-parchment-dark p-6 border-western shadow-western min-h-[80vh]">
          {children}
        </div>
      </main>
    </div>
  );
}
