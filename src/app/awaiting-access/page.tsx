import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function AwaitingAccessPage() {
  const session = await auth();
  
  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "NONE") {
    redirect("/orders");
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-parchment-dark p-8 border-western shadow-western text-center space-y-6">
        <h1 className="text-4xl font-rye text-rust">Access Pending</h1>
        <p className="font-typewriter text-lg leading-relaxed">
          Your credentials have been logged in the register, partner. 
          However, you haven't been assigned a role yet.
        </p>
        <p className="font-typewriter text-leather-light">
          Please wait for the Shop Manager or the Sheriff to grant you access to the store's books.
        </p>
        <div className="mt-8 pt-8 border-t border-leather-light/30">
          <p className="font-typewriter text-sm">Ticket ID: {session.user.id}</p>
        </div>
      </div>
    </div>
  );
}
