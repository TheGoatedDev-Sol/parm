// What the test launch sells, and how. Nothing here talks to the network.

import {
  ActivationType, BaseFeeMode, CollectFeeMode, DammV2BaseFeeMode, DammV2DynamicFeeMode, MigratedCollectFeeMode,
  MigrationFeeOption, MigrationOption, TokenAuthorityOption, TokenDecimal, TokenType, buildCurveWithCustomSqrtPrices,
  createSqrtPrices, getBaseTokenForSwap,
} from "@meteora-ag/dynamic-bonding-curve-sdk";

export const WHEELS = 100;
export const KG_PER_WHEEL = 40;
export const TOKENS = WHEELS * KG_PER_WHEEL;

// Made-up prices in free test SOL. They have nothing to do with what cheese costs.
export const FIRST_PRICE = 0.0001;
export const LAST_PRICE = 0.000105;

// Of the money raised, this much goes to the dairy. The rest starts the trading pool.
export const DAIRY_PERCENT = 90;
export const TRADING_FEE_BPS = 100;

export const ONE_TOKEN = 10n ** BigInt(TokenDecimal.SIX);
export const ONE_SOL = 10n ** BigInt(TokenDecimal.NINE);

export const TOKEN = {
  name: "PARM devnet test, no value",
  symbol: "PARM",
};

/**
 * One batch of cheese as a Meteora launch. The supply is fixed and nobody can change the token later. The
 * price is almost flat, because the cheese isn't worth more just because more people bought some.
 */
export function buildBatch() {
  return buildCurveWithCustomSqrtPrices({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: TokenDecimal.SIX,
      tokenQuoteDecimal: TokenDecimal.NINE,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: TOKENS,
      leftover: 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerLinear,
        feeSchedulerParam: {
          startingFeeBps: TRADING_FEE_BPS,
          endingFeeBps: TRADING_FEE_BPS,
          numberOfPeriod: 0,
          totalDuration: 0,
        },
      },
      dynamicFeeEnabled: false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: 100,
      poolCreationFee: 0,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.Customizable,
      migrationFee: { feePercentage: DAIRY_PERCENT, creatorFeePercentage: 100 },
      migratedPoolFee: {
        collectFeeMode: MigratedCollectFeeMode.QuoteToken,
        dynamicFee: DammV2DynamicFeeMode.Disabled,
        poolFeeBps: TRADING_FEE_BPS,
        baseFeeMode: DammV2BaseFeeMode.FeeTimeSchedulerLinear,
      },
    },
    // Locked for good, so the pool can't be emptied after the sale.
    liquidityDistribution: {
      partnerLiquidityPercentage: 0,
      partnerPermanentLockedLiquidityPercentage: 0,
      creatorLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: 100,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Timestamp,
    sqrtPrices: createSqrtPrices([FIRST_PRICE, LAST_PRICE], TokenDecimal.SIX, TokenDecimal.NINE),
  });
}

/** How many tokens buyers can get before the batch is sold out. The rest goes into the trading pool. */
export function tokensForBuyers({ sqrtStartPrice, curve }) {
  return Number(getBaseTokenForSwap(sqrtStartPrice, curve.at(-1).sqrtPrice, curve)) / Number(ONE_TOKEN);
}
