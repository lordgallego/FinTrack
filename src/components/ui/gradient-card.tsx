import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';

const cardVariants = cva(
  'relative flex flex-col justify-between h-full w-full overflow-hidden rounded-2xl p-6 border shadow-lg transition-shadow duration-300 hover:shadow-2xl backdrop-blur-md',
  {
    variants: {
      gradient: {
        orange:
          'bg-gradient-to-br from-orange-500/25 via-amber-500/15 to-slate-900/95 border-orange-400/35 hover:border-orange-300/60',
        gray:
          'bg-gradient-to-br from-slate-500/25 via-slate-700/20 to-slate-900/95 border-slate-400/30 hover:border-slate-300/55',
        purple:
          'bg-gradient-to-br from-purple-500/25 via-indigo-500/15 to-slate-900/95 border-purple-400/35 hover:border-purple-300/60',
        green:
          'bg-gradient-to-br from-emerald-500/25 via-teal-500/15 to-slate-900/95 border-emerald-400/35 hover:border-emerald-300/60',
        blue:
          'bg-gradient-to-br from-blue-500/25 via-sky-500/15 to-slate-900/95 border-blue-400/35 hover:border-blue-300/60',
        cyan:
          'bg-gradient-to-br from-cyan-500/25 via-teal-500/15 to-slate-900/95 border-cyan-400/35 hover:border-cyan-300/60',
        red:
          'bg-gradient-to-br from-rose-500/25 via-red-500/15 to-slate-900/95 border-rose-400/35 hover:border-rose-300/60',
      },
    },
    defaultVariants: {
      gradient: 'gray',
    },
  }
);

export type GradientVariant = NonNullable<VariantProps<typeof cardVariants>['gradient']>;

export interface GradientCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  badgeColor: string;
  title: string;
  description: string;
  ctaText: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  imageUrl?: string;
  headerRight?: React.ReactNode;
  titlePrefix?: React.ReactNode;
  highlightValue?: React.ReactNode;
  metaFooter?: React.ReactNode;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  (
    {
      className,
      gradient,
      badgeText,
      badgeColor,
      title,
      description,
      ctaText,
      ctaHref,
      onCtaClick,
      imageUrl,
      headerRight,
      titlePrefix,
      highlightValue,
      metaFooter,
      ...props
    },
    ref
  ) => {
    const cardAnimation = {
      rest: { scale: 1, y: 0 },
      hover: { scale: 1.03, y: -4 },
    };

    const imageAnimation = {
      rest: { scale: 1, rotate: 0 },
      hover: { scale: 1.1, rotate: 3 },
    };

    return (
      <motion.div
        variants={cardAnimation}
        initial="rest"
        whileHover="hover"
        animate="rest"
        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
        className="h-full"
        ref={ref}
      >
        <div className={cn(cardVariants({ gradient }), className)} {...props}>
          {/* Decorative animated corner graphic (bank logo / emblem) */}
          {imageUrl && (
            <motion.img
              src={imageUrl}
              alt={`${title} emblem`}
              variants={imageAnimation}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              className="absolute -right-5 -bottom-5 w-28 h-28 rounded-3xl object-cover opacity-25 pointer-events-none select-none shadow-2xl"
            />
          )}

          {/* Ambient glow matching badgeColor */}
          <div
            className="absolute -top-14 -right-14 w-36 h-36 rounded-full blur-3xl opacity-20 pointer-events-none"
            style={{ backgroundColor: badgeColor }}
          />

          {/* Card Content */}
          <div className="relative z-10 flex flex-col h-full">
            {/* Top row: Badge pill + optional action slot */}
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/55 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-200 backdrop-blur-sm w-fit max-w-[78%]">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: badgeColor }}
                />
                <span className="truncate">{badgeText}</span>
              </div>
              {headerRight && <div className="shrink-0">{headerRight}</div>}
            </div>

            {/* Title, Balance Highlight & Description */}
            <div className="flex-grow">
              <div className="flex items-center gap-2.5 mb-2">
                {titlePrefix}
                <h3 className="text-xl font-extrabold text-white tracking-tight truncate">
                  {title}
                </h3>
              </div>

              {highlightValue && <div className="my-2">{highlightValue}</div>}

              <p className="text-xs text-slate-300/80 max-w-xs leading-relaxed">
                {description}
              </p>

              {metaFooter && <div className="mt-2.5">{metaFooter}</div>}
            </div>

            {/* Call to Action */}
            {onCtaClick ? (
              <button
                type="button"
                onClick={onCtaClick}
                className="group/cta mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-white/95 hover:text-white w-fit cursor-pointer"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/cta:translate-x-1" />
              </button>
            ) : (
              <a
                href={ctaHref || '#'}
                className="group/cta mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-white/95 hover:text-white w-fit"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/cta:translate-x-1" />
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  }
);
GradientCard.displayName = 'GradientCard';

export { GradientCard, cardVariants };
