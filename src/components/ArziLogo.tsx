import React from 'react';
import { Feather } from 'lucide-react';

export function ArziLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl';
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} bg-[#2B4EFF] text-white flex items-center justify-center shadow-xs`}
      >
        <Feather className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
      </div>
      <div className="flex flex-col leading-tight">
        <span className={`${textSize} font-semibold tracking-tight text-[#141B29]`}>
          ARZI
        </span>
        <span className="text-[11px] font-medium text-[#5B6475]">
          आपकी आवाज़, आपका समाधान
        </span>
      </div>
    </div>
  );
}
