import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getPriceFromSqrtPrice, validateConfigParameters } from "@meteora-ag/dynamic-bonding-curve-sdk";
import { DAIRY_PERCENT, FIRST_PRICE, LAST_PRICE, ONE_TOKEN, TOKEN, TOKENS, buildBatch, tokensForBuyers } from "./batch.js";

const batch = buildBatch();
const ANYONE = "So11111111111111111111111111111111111111112";

test("Meteora's own rules accept the batch", () => {
  assert.doesNotThrow(() => validateConfigParameters({ ...batch, leftoverReceiver: ANYONE }));
});

test("there is one token for each kilo, before and after the sale", () => {
  assert.equal(TOKENS, 4000);
  assert.equal(batch.tokenSupply.preMigrationTokenSupply, BigInt(TOKENS) * ONE_TOKEN);
  assert.equal(batch.tokenSupply.postMigrationTokenSupply, BigInt(TOKENS) * ONE_TOKEN);
});

test("nobody can change the token or mint more", () => {
  assert.equal(batch.tokenUpdateAuthority, 1);
});

test("the price starts and ends where it should, five percent apart", () => {
  const price = (sqrtPrice) => Number(getPriceFromSqrtPrice(sqrtPrice, 6, 9));
  assert.ok(Math.abs(price(batch.sqrtStartPrice) - FIRST_PRICE) < 1e-9);
  assert.ok(Math.abs(price(batch.curve.at(-1).sqrtPrice) - LAST_PRICE) < 1e-9);
  assert.ok(Math.abs(LAST_PRICE / FIRST_PRICE - 1.05) < 1e-9);
});

test("buyers get about nine tenths of the batch, and the rest starts the pool", () => {
  assert.equal(Math.round(tokensForBuyers(batch)), 3644);
});

test("the money raised goes to the dairy, not to a partner", () => {
  assert.deepEqual(batch.migrationFee, { feePercentage: DAIRY_PERCENT, creatorFeePercentage: 100 });
  assert.equal(batch.creatorTradingFeePercentage, 100);
});

test("the trading pool is locked for good", () => {
  assert.equal(batch.creatorPermanentLockedLiquidityPercentage, 100);
  assert.equal(batch.creatorLiquidityPercentage + batch.partnerLiquidityPercentage + batch.partnerPermanentLockedLiquidityPercentage, 0);
});

test("the token says it's a test wherever its name shows up", () => {
  assert.match(TOKEN.name, /test, no value/);
  assert.ok(Buffer.byteLength(TOKEN.name) <= 32 && Buffer.byteLength(TOKEN.symbol) <= 10);
});

test("the launch script only knows devnet", () => {
  const script = readFileSync(new URL("launch.mjs", import.meta.url), "utf8");
  assert.deepEqual(script.match(/https:\/\/api\.[a-z.-]+/g), ["https://api.devnet.solana.com"]);
  assert.doesNotMatch(script, /mainnet-beta/);
});

test("the published text matches the token, and says it's worth nothing", () => {
  const published = JSON.parse(readFileSync(new URL("token.json", import.meta.url), "utf8"));
  assert.equal(published.name, TOKEN.name);
  assert.equal(published.symbol, TOKEN.symbol);
  assert.match(published.description, /worth nothing, no cheese stands behind it, and it isn't for sale/);
});
