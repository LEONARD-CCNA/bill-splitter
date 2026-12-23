# bill-splitter

For flatmates, trips and shared lunches: write down who paid for what, and it says who pays whom so that everyone is even, with the fewest payments. Bills can be shared equally, by shares or by amounts, and several people can pay one bill.

It's a React app with no server and no accounts. Your groups stay in your browser, and you send one to a friend as a link.

![A weekend trip: four payments settle five bills](docs/group.png)

## Try it

```bash
npm install
npm run dev
```

Open the address it prints and press "Show me an example". `npm run build` makes a `dist` folder that any web host can serve.

## The fewest payments

The usual way is to let the person who owes most pay the person who's owed most, again and again. It's quick and nearly right. Take five people: one is owed 500 and another 400, and three owe 400, 300 and 200. The usual way needs four payments. Three are enough: the 400 goes to the one who's owed 400, and the 300 and the 200 go to the other.

The trick is that any set of people whose balances cancel out can settle among themselves with one payment less than there are people. So the more such sets a group can be cut into, the fewer payments it needs. Finding the best cut is a hard problem in general: no known way is fast for large groups. But groups that share bills are small, so for up to 18 people who aren't even it looks at every possible set, in well under a second. For more, it pairs off balances that match, uses the usual way on the rest, and says on the page that there may be a shorter answer.

The tests compare it with a much slower program that tries every payment, on 1,500 random groups.

## Money is counted in cents

- Amounts are whole numbers of the smallest unit, so nothing is ever 0.30000000000000004. Shillings in Uganda have no cents and are treated that way.
- KES 100 between three is 33.34, 33.33 and 33.33. The parts always add up to the bill. Who gets the odd cent changes from bill to bill, so it isn't always the first person on the list, and it stays the same when you open the page again.

## Sharing a group

"Copy a link" packs the whole group into the part of the address after `#`. Browsers don't send that part to the server, so nobody but the people with the link can read it. Your friend gets a copy, and from then on the two are separate: if both add bills, they won't meet again by themselves. For a group that many people write in every day, you'd want something with a server.

You can also save a group as a file. What comes in from a link or a file is checked completely before it's used.

## What it doesn't do

- One currency per group, with no exchange rates.
- It doesn't move money. "Paid" writes down that someone has paid.
- Clearing the browser's data clears the groups. Save the ones you care about as files.

## Tests

```bash
npm run check
npm test
```

They cover the sums, and then the page itself the way a person uses it: filling in a bill, getting it wrong, settling up, undoing, and opening a friend's link.

## Licence

MIT
