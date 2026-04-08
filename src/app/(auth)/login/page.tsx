import { signIn } from "@/lib/auth";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-parchment-dark p-8 border-western shadow-western space-y-6">
        <div className="text-center">
          <h1 className="text-4xl font-rye text-leather-dark mb-2">Blacksmith Store</h1>
          <p className="font-typewriter text-leather">Authorized Personnel Only</p>
        </div>

        <div className="space-y-4 pt-6 border-t border-leather-light/30">
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/orders" });
            }}
          >
            <button className="w-full btn-western-primary text-xl flex items-center justify-center gap-2">
              Sign in with Google
            </button>
          </form>

          <div className="relative flex items-center py-4">
            <div className="flex-grow border-t border-leather-light/30"></div>
            <span className="flex-shrink-0 mx-4 font-typewriter text-leather-light text-sm">OR</span>
            <div className="flex-grow border-t border-leather-light/30"></div>
          </div>

          <form
            className="space-y-4"
            action={async (formData) => {
              "use server";
              const email = formData.get("email");
              const password = formData.get("password");
              try {
                await signIn("credentials", {
                  email,
                  password,
                  redirect: true,
                  redirectTo: "/orders"
                });
              } catch (error: any) {
                if (error.name === "AuthError") {
                  console.error("Auth error:", error.message);
                }
                throw error; // required for Next.js redirect to work
              }
            }}
          >
            <div>
              <label className="block font-typewriter text-leather-dark mb-1">Email / Docket</label>
              <input 
                name="email" 
                type="email" 
                required 
                className="w-full input-western"
                placeholder="storehand@blacksmith.com"
              />
            </div>
            <div>
              <label className="block font-typewriter text-leather-dark mb-1">Passkey</label>
              <input 
                name="password" 
                type="password" 
                required 
                className="w-full input-western"
              />
            </div>
            <button className="w-full btn-western text-xl mt-4">
              Access Register
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
