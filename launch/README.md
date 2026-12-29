# Test launch

This launches one made-up batch of PARM on Solana **devnet**, with Meteora's
[Dynamic Bonding Curve](https://docs.meteora.ag/core-products/dbc/what-is-dbc).

Devnet is Solana's test network. Its SOL is free and worth nothing, so nobody can spend real money here.
The token isn't backed by any cheese, and there is no dairy, no sale and no PARM on the real network.

## What it sets up

| | |
| --- | --- |
| Batch | 100 wheels of about 40 kg, so 4,000 tokens |
| Supply | Fixed. Nobody can mint more or change the token |
| Price | Nearly flat, from 0.0001 to 0.000105 test SOL. The cheese isn't worth more just because people buy it |
| For buyers | About 3,644 tokens. The other 356 or so go into the trading pool |
| Money raised | 90% for the dairy, 10% for the trading pool |
| Trading pool | Locked for good once the batch sells out |
| Fee | 1% per trade |

The prices are made up. Real ones would come from the dairy and from
[published parmesan prices](../docs/CONCEPT.md).

## Try it

You need Node 22 or newer. The site itself doesn't use any of this.

```sh
cd launch
npm install --ignore-scripts
npm test
```

`check` asks devnet whether it would accept the launch. It signs nothing and sends nothing:

```sh
node launch.mjs check <uri> <address>
```

`launch` does it for real on devnet, then buys one wheel's worth (40 tokens). It needs a wallet file with at
least 0.05 test SOL, free from [faucet.solana.com](https://faucet.solana.com). **Use a new wallet made for
this, never one that holds real money.** Keep the file out of git.

```sh
node launch.mjs launch <uri> <wallet file>
```

`<uri>` is where the token's name, text and picture are published. The script checks that it's talking to
devnet before it does anything, and stops if it isn't.
