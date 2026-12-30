import { useEffect, useState } from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { UserProfile, UserRole } from '../types';
import { adminUpdateUserRole, fetchAllUsersForAdmin } from '../firebase';

interface UsersPageProps {
  profile: UserProfile | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  onRequestSignIn: () => void;
}

export function UsersPage({
  profile,
  isSignedIn,
  isAdmin,
  onRequestSignIn,
}: UsersPageProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchAllUsersForAdmin()
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load users.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleRoleChange = async (uid: string, nextRole: UserRole) => {
    try {
      await adminUpdateUserRole(uid, nextRole);
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role: nextRole } : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Role Summary Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-900">User</div>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Views live road map, uses voice alert ride simulation, submits reports, and confirms nearby hazards.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-900">Contributor</div>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Trusted community reporter supporting road verification across active city corridors.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-900">Administrator</div>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Verifies critical alerts, marks repaired roads fixed, manages duplicate reports, and assigns roles.
          </p>
        </div>
      </div>

      {/* Current User Profile */}
      {!isSignedIn ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Your Account</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sign in with Google to view your contribution profile and access role-based controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
        profile && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                {isAdmin ? <Shield className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">{profile.displayName}</div>
                <div className="text-xs text-slate-500 capitalize">Role: {profile.role}</div>
              </div>
            </div>
            <div className="flex items-center gap-6 text-xs">
              <div>
                <div className="text-slate-500">Reports</div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {profile.reportsCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Verifications</div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {profile.verificationsCount}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* Admin User Directory (Public non-PII profiles only) */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Community Directory</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Emails are isolated in private user subcollections and never exposed in the public directory.
            </p>
          </div>
          {error && <div className="px-5 py-3 text-xs text-red-600 bg-red-50">{error}</div>}
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading directory...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Display Name</th>
                    <th className="py-3 px-4 text-right">Reports</th>
                    <th className="py-3 px-4 text-right">Verifications</th>
                    <th className="py-3 px-5">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-medium text-slate-900">{u.displayName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {u.reportsCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {u.verificationsCount}
                      </td>
                      <td className="py-3 px-5">
                        <select
                          value={u.role}
                          onChange={(e) => {
                            void handleRoleChange(u.uid, e.target.value as UserRole);
                          }}
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-800"
                        >
                          <option value="user">User</option>
                          <option value="contributor">Contributor</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
