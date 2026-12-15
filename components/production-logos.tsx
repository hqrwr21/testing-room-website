import Image from 'next/image';

const marks = [
  {
    src: '/logos/LXK%20-%20MAIN%20LOGO%20-%20WHITE.png',
    alt: 'LXK Productions',
    width: 1080,
    height: 1081,
  },
  {
    src: '/logos/STUDIO%20BYTES%20LOGO%20-%20WHITE%20RED.png',
    alt: 'Studio Bytes',
    width: 4000,
    height: 4412,
  },
] as const;

function Mark({
  mark,
  className,
  sizes,
}: {
  mark: (typeof marks)[number];
  className: string;
  sizes?: string;
}) {
  return (
    <Image
      src={mark.src}
      alt={mark.alt}
      width={mark.width}
      height={mark.height}
      sizes={sizes}
      className={className}
    />
  );
}

/** Desktop side rails. Fixed, and kept out of the tap path. */
export function ProductionLogoRails() {
  return (
    <div
      className="production-logos pointer-events-none fixed inset-y-0 left-0 right-0 z-30 hidden items-center justify-between px-4 lg:flex xl:px-8"
      aria-label="Production logos"
    >
      {marks.map((mark) => (
        <Mark
          key={mark.alt}
          mark={mark}
          sizes="(min-width: 1280px) 160px, 112px"
          className="h-24 w-24 object-contain opacity-50 xl:h-36 xl:w-36"
        />
      ))}
    </div>
  );
}

/** Phone footer. In the document flow so it never covers the page. */
export function ProductionLogoBar() {
  return (
    <div
      className="production-logos flex shrink-0 items-center justify-center gap-8 border-t border-[#C8102E]/15 bg-[#181816] px-4 py-3 lg:hidden"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      aria-label="Production logos"
    >
      {marks.map((mark) => (
        <Mark key={mark.alt} mark={mark} className="h-14 w-14 object-contain opacity-50" />
      ))}
    </div>
  );
}
