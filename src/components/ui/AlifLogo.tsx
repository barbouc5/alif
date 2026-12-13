export function AlifLogo({ className, alt = '' }: { className: string; alt?: string }) {
  return <img src="/assets/branding/alif-logo.png" alt={alt} width={384} height={384}
    className={`shrink-0 object-contain ${className}`} />;
}
