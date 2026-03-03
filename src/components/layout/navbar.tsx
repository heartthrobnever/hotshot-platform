"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";

export default function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const navLinks = getNavLinks(user?.role);

  return (
    <nav className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Link href="/dashboard" className="flex items-center space-x-2">
              <span className="text-xl font-bold text-blue-600">Hotshot</span>
            </Link>

            {user && (
              <div className="hidden sm:flex sm:ml-8 sm:space-x-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      pathname === link.href || pathname.startsWith(link.href + "/")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-4">
            {user ? (
              <>
                <span className="text-sm text-gray-500">
                  {user.first_name} {user.last_name}
                  <span className="ml-1 text-xs uppercase text-gray-400">({user.role})</span>
                </span>
                <button
                  onClick={handleLogout}
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm text-gray-600 hover:text-gray-900">
                  Login
                </Link>
                <Link
                  href="/register"
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}

function getNavLinks(role?: string) {
  const links = [
    { href: "/dashboard", label: "Dashboard" },
  ];

  if (role === "shipper") {
    links.push(
      { href: "/loads", label: "My Loads" },
      { href: "/loads/new", label: "Post Load" },
      { href: "/messages", label: "Messages" }
    );
  } else if (role === "dispatcher") {
    links.push(
      { href: "/loads/available", label: "Available Loads" },
      { href: "/loads", label: "Company Loads" },
      { href: "/messages", label: "Messages" }
    );
  } else if (role === "driver") {
    links.push(
      { href: "/loads", label: "My Loads" },
      { href: "/messages", label: "Messages" }
    );
  }

  return links;
}
