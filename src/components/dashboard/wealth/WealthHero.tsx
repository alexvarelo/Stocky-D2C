import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import type { Portfolio } from "@/api/portfolio/usePortfolios";
import { DepthFigure } from "@/components/backgrounds/DepthFigure";
import { WealthInsight } from "./WealthInsight";
import { useAnimatedNumber } from "@/hooks/useAnimatedNumber";
import { useTranslation } from "react-i18next";
import { formatPercentage } from "@/lib/formatters";

interface WealthHeroProps {
    portfolios: Portfolio[];
    /** With a photo behind: a taller hero and a larger figure, so the photo can be seen. */
    immersive?: boolean;
    /** Buttons shown at the top right. */
    actions?: ReactNode;
}

export const WealthHero = ({ portfolios, immersive = false, actions }: WealthHeroProps) => {
    const { t } = useTranslation('dashboard');
    const totalValue = portfolios.reduce((sum, p) => sum + (p.total_value || 0), 0);

    // Cost Basis = Value / (1 + Return%), same derivation used across the dashboard stat cards
    const totalInvested = portfolios.reduce((sum, p) => {
        const value = p.total_value || 0;
        const returnPct = (p.total_return_percentage || 0) / 100;
        const costBasis = returnPct === -1 ? 0 : value / (1 + returnPct);
        return sum + costBasis;
    }, 0);

    const netProfitLoss = totalValue - totalInvested;
    const returnPct = totalInvested > 0 ? (netProfitLoss / totalInvested) * 100 : 0;
    const isPositive = netProfitLoss >= 0;
    const holdingsCount = portfolios.reduce((sum, p) => sum + (p.holdings_count || 0), 0);

    const animatedValue = useAnimatedNumber(totalValue);

    return (
        <motion.div
            // On a photo the figure sits between its layers, and a transform here would break that.
            initial={immersive ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className={cn("flex flex-col", immersive && "min-h-[min(46vh,460px)]")}
        >
            <div className="flex items-start justify-between gap-3">
                <div className={cn("min-w-0", immersive && "rounded-full bg-[#06070a]/65")}>
                    <WealthInsight />
                </div>
                {actions && <div className="shrink-0">{actions}</div>}
            </div>

            <p className={cn("text-sm font-medium text-muted-foreground", immersive ? "mt-auto pt-10" : "mt-4")}>{t('wealth.total')}</p>
            <div className="mt-2 flex flex-wrap items-end gap-3">
                <h1
                    className={cn(
                        "font-bold tracking-tight leading-none tabular-nums",
                        immersive ? "text-[44px] sm:text-[72px] xl:text-[88px]" : "text-[40px] sm:text-[48px]",
                    )}
                >
                    {immersive ? (
                        <DepthFigure final={formatCurrency(totalValue)}>{formatCurrency(animatedValue)}</DepthFigure>
                    ) : (
                        formatCurrency(animatedValue)
                    )}
                </h1>
                <span className={`mb-1 text-lg font-semibold ${isPositive ? "text-primary" : "text-danger"}`}>
                    {isPositive ? "+" : ""}
                    {formatPercentage(returnPct)}
                </span>
            </div>

            <p className="mt-1.5 text-sm text-muted-foreground">
                <span className={isPositive ? "font-medium text-primary" : "font-medium text-danger"}>
                    {isPositive ? "+" : "-"}
                    {formatCurrency(Math.abs(netProfitLoss))}
                </span>
                {" "}
                {t(isPositive ? 'wealth.gainedOn' : 'wealth.lostOn', { invested: formatCurrency(totalInvested) })}
            </p>

            <div className="mt-4 flex gap-6 text-sm text-muted-foreground">
                <span>{t('wealth.holdings', { count: holdingsCount })}</span>
                <span>{t('wealth.portfolios', { count: portfolios.length })}</span>
            </div>
        </motion.div>
    );
};
