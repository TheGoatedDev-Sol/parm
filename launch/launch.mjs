// Launches one made-up batch of PARM on Solana devnet with Meteora's Dynamic Bonding Curve, then buys one
// wheel's worth. Devnet is the test network: its SOL is free and worth nothing.
//
//   node launch.mjs check <uri> <address>  tries the launch without signing, sending or spending anything
//   node launch.mjs launch <uri> <wallet>  does it for real on devnet, once
//
// <uri> is where token.json is published, <address> is any devnet address with some test SOL, and <wallet>
// is a devnet keypair file.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  DynamicBondingCurveClient, NATIVE_MINT, SwapMode, deriveDbcPoolAddress, getCurrentPoint, validateConfigParameters,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import {
  address, appendTransactionMessageInstructions, compileTransaction, createDefaultRpcTransport, createKeyPairSignerFromBytes,
  createNoopSigner, createSolanaRpcFromTransport, createTransactionMessage, generateKeyPairSigner, getBase64EncodedWireTransaction,
  getSignatureFromTransaction, pipe, setTransactionMessageFeePayerSigner, setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { KG_PER_WHEEL, ONE_SOL, ONE_TOKEN, TOKEN, buildBatch } from "./batch.js";

const DEVNET = "https://api.devnet.solana.com";
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const RECORD = new URL("devnet.json", import.meta.url);
const NEEDED = ONE_SOL / 20n;
const CONFIRM_SECONDS = 60;
const TRIES = 5;

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const connection = createDefaultRpcTransport({ url: DEVNET });

// The free devnet server turns people away when they ask too fast, so this waits longer each time.
async function patiently(request) {
  for (let tries = 1; ; tries++) {
    try {
      return await connection(request);
    } catch (error) {
      if (error.context?.statusCode !== 429 || tries === TRIES) throw error;
      await wait(2 ** tries);
    }
  }
}

const rpc = createSolanaRpcFromTransport(patiently);
const client = new DynamicBondingCurveClient(rpc);
const explorer = (kind, id) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

// The same program also runs on mainnet, with real money. So this makes sure where it is first.
async function assertDevnet() {
  if ((await rpc.getGenesisHash().send()) !== DEVNET_GENESIS) throw new Error("This isn't devnet, so nothing was sent.");
}

async function prepare(instructions, payer) {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  return pipe(
    createTransactionMessage({ version: 0 }),
    (message) => setTransactionMessageFeePayerSigner(payer, message),
    (message) => setTransactionMessageLifetimeUsingBlockhash(blockhash, message),
    (message) => appendTransactionMessageInstructions(instructions, message),
  );
}

async function simulate(message) {
  const transaction = getBase64EncodedWireTransaction(compileTransaction(message));
  const { value } = await rpc
    .simulateTransaction(transaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true })
    .send();
  if (value.err) {
    const reason = JSON.stringify(value.err, (_, part) => (typeof part === "bigint" ? Number(part) : part));
    throw new Error(`Devnet would refuse this: ${reason}\n${value.logs?.slice(-8).join("\n")}`);
  }
  return value;
}

async function send(instructions, payer) {
  const message = await prepare(instructions, payer);
  await simulate(message);
  const transaction = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(transaction);
  await rpc.sendTransaction(getBase64EncodedWireTransaction(transaction), { encoding: "base64" }).send();
  for (let i = 0; i < CONFIRM_SECONDS; i++) {
    const [status] = (await rpc.getSignatureStatuses([signature]).send()).value;
    if (status?.err) throw new Error(`Failed: ${explorer("tx", signature)}`);
    if (status && status.confirmationStatus !== "processed") return signature;
    await wait(1);
  }
  throw new Error(`Not confirmed after ${CONFIRM_SECONDS} seconds. Look before trying again: ${explorer("tx", signature)}`);
}

// The settings for this batch and its token, as one transaction.
async function buildLaunch(payer, uri) {
  const [config, mint] = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner()]);
  const batch = buildBatch();
  validateConfigParameters({ ...batch, leftoverReceiver: payer.address });
  const { instructions } = await client.partner.createConfigAndPool({
    ...batch,
    payer,
    config,
    feeClaimer: payer.address,
    leftoverReceiver: payer.address,
    quoteMint: NATIVE_MINT,
    preCreatePoolParam: { ...TOKEN, uri, baseMint: mint, poolCreator: payer },
  });
  const pool = await deriveDbcPoolAddress(NATIVE_MINT, mint.address, config.address);
  return { instructions, config: config.address, mint: mint.address, pool };
}

async function buyOneWheel(buyer, pool) {
  const virtualPool = await client.state.getPool(pool);
  if (!virtualPool) throw new Error("Devnet doesn't show the new pool yet. Run the same command again to buy.");
  const config = await client.state.getPoolConfig(virtualPool.poolState.config);
  const order = { swapBaseForQuote: false, swapMode: SwapMode.ExactOut, amountOut: BigInt(KG_PER_WHEEL) * ONE_TOKEN };
  const currentPoint = await getCurrentPoint(rpc, config.activationType);
  const { maximumAmountIn } = client.pool.swapQuote2({ ...order, virtualPool, config, currentPoint, slippageBps: 100 });
  const { instructions } = await client.pool.swap2({ ...order, maximumAmountIn, owner: buyer, pool, referralTokenAccount: null });
  return instructions;
}

async function check(uri, payerAddress) {
  const payer = createNoopSigner(address(payerAddress));
  const { instructions } = await buildLaunch(payer, uri);
  const { unitsConsumed } = await simulate(await prepare(instructions, payer));
  console.log(`Devnet accepts the launch (${unitsConsumed} compute units). Nothing was sent.`);
}

async function launch(uri, walletFile) {
  const wallet = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(readFileSync(walletFile, "utf8"))));
  let record = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")) : null;
  if (record?.buyTransaction) throw new Error("Already launched, see devnet.json.");
  const save = () => writeFileSync(RECORD, `${JSON.stringify(record, null, 2)}\n`);

  if (!record) {
    const { value: balance } = await rpc.getBalance(wallet.address).send();
    if (balance < NEEDED) throw new Error(`${wallet.address} needs at least 0.05 test SOL. Get some at https://faucet.solana.com`);
    const { instructions, ...accounts } = await buildLaunch(wallet, uri);
    record = { network: "devnet", wallet: wallet.address, ...accounts, launchTransaction: await send(instructions, wallet) };
    save();
  }
  console.log("Launched:", explorer("tx", record.launchTransaction));

  record.buyTransaction = await send(await buyOneWheel(wallet, record.pool), wallet);
  save();
  console.log("Bought one wheel:", explorer("tx", record.buyTransaction));
  console.log("Token:", explorer("address", record.mint));
}

const [command, uri, who] = process.argv.slice(2);
const run = { check, launch }[command];
if (run && uri && who) {
  await assertDevnet();
  await run(uri, who);
} else {
  console.log("Use: node launch.mjs check <uri> <address>, or node launch.mjs launch <uri> <wallet>");
}
