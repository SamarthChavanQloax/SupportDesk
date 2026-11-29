import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { Button, Input } from '../components/ui';
import { changeMyPassword, updateMyProfile } from '../features/users/api/users.api';
import { useAuth } from '../lib/auth';

export function ProfilePage() {
  const { user, updateSessionUser } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const profileMutation = useMutation({
    mutationFn: () => updateMyProfile(name.trim()),
    onSuccess: (updated) => {
      updateSessionUser?.(updated);
      setProfileErr(null);
      setProfileMsg('Profile name updated successfully.');
    },
    onError: (err: any) => {
      setProfileMsg(null);
      setProfileErr(err?.message || 'Failed to update profile.');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => changeMyPassword(currentPassword, newPassword),
    onSuccess: (res) => {
      setPwErr(null);
      setPwMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (err: any) => {
      setPwMsg(null);
      setPwErr(err?.message || 'Failed to change password.');
    },
  });

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setProfileErr('Name must be at least 2 characters.');
      return;
    }
    profileMutation.mutate();
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }
    passwordMutation.mutate();
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172B4D]">
            Profile & Security
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your account information and update your password.
          </p>
        </div>

        {/* Account Summary & Name Update */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <p className="text-sm font-bold text-slate-900">{user?.email}</p>
              <p className="text-xs text-slate-500">Account identifier</p>
            </div>
            <span className="rounded-full bg-[#0D9488]/10 px-3 py-1 text-xs font-bold capitalize text-[#0D9488]">
              {user?.role}
            </span>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <Input
              label="Display Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {profileMsg ? (
              <p role="status" className="text-xs font-medium text-teal-700">
                {profileMsg}
              </p>
            ) : null}
            {profileErr ? (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {profileErr}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                isLoading={profileMutation.isPending}
                loadingText="Saving..."
              >
                Save Profile
              </Button>
            </div>
          </form>
        </section>

        {/* Change Password */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#172B4D]">Change Password</h2>
          <p className="mt-1 text-xs text-slate-500">
            Must be at least 8 characters with uppercase, lowercase, and a number.
          </p>

          <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {pwMsg ? (
              <p role="status" className="text-xs font-medium text-teal-700">
                {pwMsg}
              </p>
            ) : null}
            {pwErr ? (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {pwErr}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                isLoading={passwordMutation.isPending}
                loadingText="Updating..."
              >
                Update Password
              </Button>
            </div>
          </form>
        </section>
      </div>
    </AppLayout>
  );
}
