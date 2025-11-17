'use client';

import { Eye } from 'lucide-react';

/**
 * BRUTALIST LOGO OPTIONS FOR ALETHEIA
 * ====================================
 *
 * Here are 10 brutalist logo design concepts:
 */

// Option 1: Stacked Blocks with Eye
export function Logo1({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: 'h-8',
    md: 'h-12',
    lg: 'h-16'
  };

  return (
    <div className="flex items-center gap-2">
      <div className={`${sizes[size]} aspect-square border-4 border-foreground bg-foreground flex items-center justify-center`}>
        <Eye className="h-[60%] w-[60%] text-background" strokeWidth={3} />
      </div>
      <div className="brutalist-title text-xl leading-none">
        ALETHEIA
      </div>
    </div>
  );
}

// Option 2: Triple Border Eye
export function Logo2({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: 'h-8',
    md: 'h-12',
    lg: 'h-16'
  };

  return (
    <div className="flex items-center gap-3">
      <div className="relative">
        <div className={`${sizes[size]} aspect-square border-4 border-foreground`} />
        <div className={`${sizes[size]} aspect-square border-4 border-foreground absolute inset-0 translate-x-1 translate-y-1`} />
        <div className={`${sizes[size]} aspect-square border-4 border-foreground bg-background absolute inset-0 translate-x-2 translate-y-2 flex items-center justify-center`}>
          <Eye className="h-[60%] w-[60%]" strokeWidth={3} />
        </div>
      </div>
      <div className="brutalist-title text-xl">A</div>
    </div>
  );
}

// Option 3: Grid Pattern Eye
export function Logo3({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: 'h-8',
    md: 'h-12',
    lg: 'h-16'
  };

  return (
    <div className="flex flex-col gap-0">
      <div className="flex gap-0">
        <div className="w-3 h-3 border-2 border-foreground bg-foreground" />
        <div className="w-3 h-3 border-2 border-foreground" />
        <div className="w-3 h-3 border-2 border-foreground bg-foreground" />
      </div>
      <div className="flex gap-0">
        <div className="w-3 h-3 border-2 border-foreground" />
        <div className="w-3 h-3 border-2 border-foreground bg-foreground flex items-center justify-center">
          <div className="w-1 h-1 bg-background rounded-full" />
        </div>
        <div className="w-3 h-3 border-2 border-foreground" />
      </div>
      <div className="flex gap-0">
        <div className="w-3 h-3 border-2 border-foreground bg-foreground" />
        <div className="w-3 h-3 border-2 border-foreground" />
        <div className="w-3 h-3 border-2 border-foreground bg-foreground" />
      </div>
    </div>
  );
}

// Option 4: Diagonal Slash with A
export function Logo4({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="relative inline-block">
      <div className="brutalist-title text-4xl leading-none">A</div>
      <div className="absolute top-0 left-0 w-full h-full">
        <div className="w-1 h-full bg-foreground transform rotate-[20deg] translate-x-3" />
      </div>
    </div>
  );
}

// Option 5: Boxed Letters
export function Logo5({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="flex gap-0">
      {['A', 'L', 'E'].map((letter, i) => (
        <div
          key={i}
          className={`w-10 h-10 border-4 border-foreground flex items-center justify-center brutalist-title text-lg ${
            i % 2 === 0 ? 'bg-foreground text-background' : 'bg-background text-foreground'
          }`}
        >
          {letter}
        </div>
      ))}
    </div>
  );
}

// Option 6: Split Eye Symbol
export function Logo6({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="flex items-center gap-1">
      <div className="flex flex-col gap-0">
        <div className="h-2 w-8 bg-foreground border-2 border-foreground" />
        <div className="h-2 w-8 bg-background border-2 border-foreground" />
        <div className="h-2 w-8 bg-foreground border-2 border-foreground" />
      </div>
      <div className="w-3 h-3 bg-foreground rounded-full border-2 border-foreground" />
    </div>
  );
}

// Option 7: Stacked Typography
export function Logo7({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="flex flex-col gap-0 border-4 border-foreground p-2">
      <div className="brutalist-title text-xs leading-none border-b-2 border-foreground pb-1">TRUTH</div>
      <div className="brutalist-title text-2xl leading-none pt-1">ALETHEIA</div>
    </div>
  );
}

// Option 8: Modular Blocks
export function Logo8({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="flex gap-1">
      <div className="flex flex-col gap-1">
        <div className="w-4 h-4 bg-foreground border-2 border-foreground" />
        <div className="w-4 h-4 bg-background border-2 border-foreground" />
      </div>
      <div className="flex flex-col gap-1">
        <div className="w-4 h-4 bg-background border-2 border-foreground" />
        <div className="w-4 h-4 bg-foreground border-2 border-foreground" />
      </div>
      <div className="flex flex-col gap-1">
        <div className="w-4 h-4 bg-foreground border-2 border-foreground" />
        <div className="w-4 h-4 bg-background border-2 border-foreground" />
      </div>
    </div>
  );
}

// Option 9: Corner Bracket Eye
export function Logo9({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className="relative w-12 h-12 flex items-center justify-center">
      {/* Top-left corner */}
      <div className="absolute top-0 left-0 w-4 h-1 bg-foreground" />
      <div className="absolute top-0 left-0 w-1 h-4 bg-foreground" />

      {/* Top-right corner */}
      <div className="absolute top-0 right-0 w-4 h-1 bg-foreground" />
      <div className="absolute top-0 right-0 w-1 h-4 bg-foreground" />

      {/* Bottom-left corner */}
      <div className="absolute bottom-0 left-0 w-4 h-1 bg-foreground" />
      <div className="absolute bottom-0 left-0 w-1 h-4 bg-foreground" />

      {/* Bottom-right corner */}
      <div className="absolute bottom-0 right-0 w-4 h-1 bg-foreground" />
      <div className="absolute bottom-0 right-0 w-1 h-4 bg-foreground" />

      {/* Center eye */}
      <Eye className="h-6 w-6 z-10" strokeWidth={3} />
    </div>
  );
}

// Option 10: Pixelated Eye
export function Logo10({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const pixel = "w-1.5 h-1.5 border border-foreground";

  return (
    <div className="flex flex-col gap-0">
      <div className="flex gap-0">
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
      </div>
      <div className="flex gap-0">
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
        <div className={`${pixel}`} />
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
      </div>
      <div className="flex gap-0">
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
      </div>
      <div className="flex gap-0">
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
        <div className={`${pixel}`} />
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
      </div>
      <div className="flex gap-0">
        <div className={`${pixel}`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel} bg-foreground`} />
        <div className={`${pixel}`} />
      </div>
    </div>
  );
}

// Gallery view to see all options
export function LogoGallery() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8 p-8">
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo1 />
        <span className="brutalist-mono text-xs">OPTION 1</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo2 />
        <span className="brutalist-mono text-xs">OPTION 2</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo3 />
        <span className="brutalist-mono text-xs">OPTION 3</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo4 />
        <span className="brutalist-mono text-xs">OPTION 4</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo5 />
        <span className="brutalist-mono text-xs">OPTION 5</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo6 />
        <span className="brutalist-mono text-xs">OPTION 6</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo7 />
        <span className="brutalist-mono text-xs">OPTION 7</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo8 />
        <span className="brutalist-mono text-xs">OPTION 8</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo9 />
        <span className="brutalist-mono text-xs">OPTION 9</span>
      </div>
      <div className="flex flex-col items-center gap-2 border-4 border-foreground p-4">
        <Logo10 />
        <span className="brutalist-mono text-xs">OPTION 10</span>
      </div>
    </div>
  );
}
