"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { useTheme } from "@/components/theme/theme-context";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const navLinks = getNavLinks(user?.role);

  return (
    <nav className="bg-white dark:bg-purple-900 border-b border-gray-200 dark:border-purple-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Link href="/" className="flex items-center space-x-2">
              <span className="text-xl font-bold text-blue-600 dark:text-purple-400">Hotshot</span>
            </Link>

            {user && (
              <div className="hidden sm:flex sm:ml-8 sm:space-x-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      pathname === link.href || pathname.startsWith(link.href + "/")
                        ? "bg-blue-50 text-blue-700 dark:bg-purple-800 dark:text-purple-200"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50 dark:text-purple-300 dark:hover:text-white dark:hover:bg-purple-800"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-4">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:text-purple-300 dark:hover:bg-purple-800 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "light" ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              )}
            </button>

            {user ? (
              <>
                <span className="text-sm text-gray-500 dark:text-purple-300">
                  {user.first_name} {user.last_name}
                  <span className="ml-1 text-xs uppercase text-gray-400 dark:text-purple-400">({user.role})</span>
                </span>
                <button
                  onClick={handleLogout}
                  className="text-sm text-gray-600 hover:text-gray-900 dark:text-purple-300 dark:hover:text-white"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm text-gray-600 hover:text-gray-900 dark:text-purple-300 dark:hover:text-white">
                  Login
                </Link>
                <Link
                  href="/register"
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 dark:bg-purple-600 dark:hover:bg-purple-500"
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
    { href: "/dashboard", label: "Dashboard" }, { href: "/profile", label: "Profile" },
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
      { href: "/loads/available", label: "Available Loads" },
      { href: "/loads", label: "My Loads" },
      { href: "/messages", label: "Messages" }
    );
  }

  return links;
}
