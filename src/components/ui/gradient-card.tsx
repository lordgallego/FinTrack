import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';

const cardVariants = cva(
  'relative flex flex-col justify-between h-full w-full overflow-hidden rounded-2xl p-6 border shadow-sm transition-shadow duration-300 hover:shadow-xl',
  {
    variants: {
      gradient: {
        orange:
          'bg-gradient-to-br from-orange-100 to-amber-200/60 border-orange-200/80 dark:from-orange-500/25 dark:via-amber-500/15 dark:to-slate-900/95 dark:border-orange-400/35',
        gray:
          'bg-gradient-to-br from-slate-100 to-slate-200/70 border-slate-200 dark:from-slate-500/25 dark:via-slate-700/20 dark:to-slate-900/95 dark:border-slate-400/30',
        purple:
          'bg-gradient-to-br from-purple-100 to-indigo-200/60 border-purple-200/80 dark:from-purple-500/25 dark:via-indigo-500/15 dark:to-slate-900/95 dark:border-purple-400/35',
        green:
          'bg-gradient-to-br from-emerald-100 to-teal-200/60 border-emerald-200/80 dark:from-emerald-500/25 dark:via-teal-500/15 dark:to-slate-900/95 dark:border-emerald-400/35',
        blue:
          'bg-gradient-to-br from-blue-100 to-sky-200/60 border-blue-200/80 dark:from-blue-500/25 dark:via-sky-500/15 dark:to-slate-900/95 dark:border-blue-400/35',
        cyan:
          'bg-gradient-to-br from-cyan-100 to-teal-200/60 border-cyan-200/80 dark:from-cyan-500/25 dark:via-teal-500/15 dark:to-slate-900/95 dark:border-cyan-400/35',
        red:
          'bg-gradient-to-br from-rose-100 to-red-200/60 border-rose-200/80 dark:from-rose-500/25 dark:via-red-500/15 dark:to-slate-900/95 dark:border-rose-400/35',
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
          {/* Decorative animated corner graphic (official bank logo) */}
          {imageUrl && (
            <motion.img
              src={imageUrl}
              alt={`${title} logo`}
              variants={imageAnimation}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              className="absolute -right-5 -bottom-5 w-28 h-28 rounded-3xl object-cover opacity-35 dark:opacity-25 pointer-events-none select-none shadow-xl"
            />
          )}

          {/* Card Content */}
          <div className="relative z-10 flex flex-col h-full">
            {/* Top row: Badge pill + optional action slot */}
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/75 dark:bg-slate-950/55 border border-black/5 dark:border-white/10 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 backdrop-blur-sm w-fit max-w-[80%]">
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
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                  {title}
                </h3>
              </div>

              {highlightValue && <div className="my-2">{highlightValue}</div>}

              <p className="text-xs text-slate-600 dark:text-slate-300/85 max-w-xs leading-relaxed">
                {description}
              </p>

              {metaFooter && <div className="mt-2.5">{metaFooter}</div>}
            </div>

            {/* Call to Action */}
            {onCtaClick ? (
              <button
                type="button"
                onClick={onCtaClick}
                className="group/cta mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white/95 hover:text-slate-950 dark:hover:text-white w-fit cursor-pointer"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/cta:translate-x-1" />
              </button>
            ) : (
              <a
                href={ctaHref || '#'}
                className="group/cta mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white/95 hover:text-slate-950 dark:hover:text-white w-fit"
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
