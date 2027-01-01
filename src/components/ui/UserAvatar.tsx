'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/format';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 rounded-md text-[10px]',
  sm: 'h-8 w-8 rounded-lg text-xs',
  md: 'h-10 w-10 rounded-xl text-sm',
  lg: 'h-14 w-14 rounded-2xl text-base',
  xl: 'h-20 w-20 rounded-2xl text-xl',
};

interface UserAvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  isFounder?: boolean;
  className?: string;
}

export function UserAvatar({
  username,
  avatarUrl,
  size = 'sm',
  isFounder = false,
  className,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initials = (username || 'TR').replace(/^@/, '').slice(0, 2).toUpperCase();
  const showImage = Boolean(avatarUrl && failedSrc !== avatarUrl);

  return (
    <div
      className={cn(
        'relative overflow-hidden flex items-center justify-center font-bold uppercase shrink-0 select-none border',
        SIZE_MAP[size],
        isFounder
          ? 'border-amber-500/45 bg-amber-500/15 text-amber-400'
          : 'border-emerald-500/25 bg-emerald-500/15 text-emerald-500',
        className
      )}
    >
      {showImage ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={avatarUrl!}
          alt={`${username} profil fotoğrafı`}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(avatarUrl || null)}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
