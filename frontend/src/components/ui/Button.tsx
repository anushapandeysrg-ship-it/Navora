import { ButtonHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'warning' | 'ghost';
}

const variants = {
  primary: 'bg-cherry text-white shadow-sm hover:brightness-110',
  secondary: 'bg-iron text-white shadow-sm hover:bg-noir',
  tertiary: 'bg-white text-noir border border-navora-border hover:bg-eggshell',
  warning: 'bg-gold text-noir hover:brightness-95',
  ghost: 'text-cherry hover:bg-cherry/10',
};

export function Button({ variant = 'primary', className, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
