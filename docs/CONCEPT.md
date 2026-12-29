# How PARM would work

Everything here is a proposal. So far there is a demo site and a [test launch](../launch/README.md) with free
test money. No dairy has agreed to take part.

## The problem

Dairies pay their farmers every 30 days, but parmesan has to age at least 12 months before it can
be sold, and many wheels age for 24 months or more. That ties up a lot of cash in cheese.

Banks already lend against the wheels, typically 60 to 80% of their value. It works, but it is a
loan, and only the bank and the dairy can take part.

## The idea

Sell the ageing cheese itself, in 1 kg pieces, to anyone.

| Step | What happens |
|---|---|
| 1. Inspect | At 12 months, an expert taps each wheel with a hammer and listens for faults. Only wheels that pass are used. |
| 2. List | The dairy lists a batch, for example 100 wheels, with the ID of every wheel. |
| 3. Sell | The batch sells through a Meteora bonding curve. The dairy gets cash. |
| 4. Age | The wheels stay in storage. Tokens can change hands in the meantime. |
| 5. Finish | At 24 months, holders claim cheese or take a share of the wholesale sale. Used tokens are destroyed. |

Each batch is its own token with a fixed supply, so one dairy's problem doesn't spread to another's.

## Example numbers

Based on 100 wheels of about 40 kg and Milan wholesale prices from the week of 30 November 2026.

| | 12 months | 24 months |
|---|---|---|
| Price per kg | €15.60 | €18.93 |
| One wheel | €624 | €757 |
| 100 wheels | €62,400 | €75,720 |

The gap is €13,320, or about 21%, **before any costs**. Storage, insurance, inspection, fees and the
weight cheese loses as it dries all come out of it. Both prices are from the same week, so this
shows what older cheese sells for today, not what a wheel bought today will be worth in a year.

## Who it's for

- **Dairies** that want cash now without taking on more debt.
- **Restaurants and delis** that already buy parmesan and want to lock in a price.
- **Anyone else** who would like to own a piece of a cheese wheel.

**First users:** one small dairy, one batch of 100 wheels, and the restaurants and delis it already
sells to.

## Open problems

These need real answers before anyone builds this for real.

1. **It starts at month 12.** A dairy's tightest stretch is the first 12 months, and PARM only pays
   out after the hammer test. It helps dairies that want to age wheels longer. Selling younger
   wheels at a discount could help sooner, but buyers would carry the risk of a wheel failing.
2. **Why not just sell the cheese?** A 12-month wheel can already be sold wholesale. PARM has to
   beat that, for example by letting the dairy keep a share of the 24-month price.
3. **Trust.** Someone has to prove the wheels exist, are stored well and aren't pledged twice. That
   means an independent warehouse and regular checks, not just a token.
4. **Weight loss.** Cheese loses weight as it dries. A wheel that backs 40 tokens at month 12 may not have
   40 kg left at month 24. A real batch would need fewer tokens per wheel, or some spare cheese.
5. **Law.** Tokens bought in the hope of a profit may count as securities. This needs a lawyer in
   every country where it is offered.
6. **Price risk.** Parmesan prices can fall, and holders could lose money.
7. **Claiming cheese.** Shipping 1 kg of food across borders is slow and expensive. Local pickup or
   a minimum claim size may be needed.
8. **Thin trading.** 4,000 tokens is a small market, so selling early could mean a poor price.
9. **The name.** "Parmigiano Reggiano" and "Parmesan" are protected in the EU. Check that before
   using PARM as a product name there.

## After parmesan

The same approach could suit other things that gain value with age, such as whisky, wine and cured ham.
