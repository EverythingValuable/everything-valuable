import { test, expect } from "bun:test";
import { applyReserves, listSales, normLot } from "../../server/importer.js";
import { makeD1 } from "./d1shim.js";
import { store, ensureSchema } from "../../server/store.js";

test("reserves from a seller's file, matched by lot number within one sale", async () => {
  const db = makeD1();
  await ensureSchema(db);
  const s = store(db);
  const me = { email: "ch@x.com", role: "seller" };
  const base = { seller_email: me.email, sale_ref: "liveauctioneers:1", sale_title: "Sale one", status: "first_bids" };
  const a = await s.create("Item", { ...base, lot_number: "3", title: "A", prisometer_start_price: 400, reserve_price: 280 });
  const b = await s.create("Item", { ...base, lot_number: "011", title: "B", prisometer_start_price: 1000, reserve_price: 700 });
  const c = await s.create("Item", { ...base, lot_number: "12", title: "C", prisometer_start_price: 200, reserve_price: 140 });
  await s.create("Item", { seller_email: me.email, lot_number: "3", title: "Single", status: "first_bids" });
  await s.create("Item", { ...base, seller_email: "other@x.com", lot_number: "3", title: "Not mine" });

  const rows = [{ lot: "3", reserve: 550, start: 200 }, { lot: "11", reserve: 0, start: 400 }, { lot: "12", reserve: 0, start: 0 }, { lot: "99", reserve: 10, start: 5 }];
  // preview first: nothing written
  let r = await applyReserves(db, me, { sale_ref: "liveauctioneers:1", rows, use_start_when_missing: true });
  expect(r.matched).toBe(3); expect(r.updated).toBe(0); expect(r.unmatched_rows).toBe(1);
  expect(r.above_price.map(x => x.title)).toEqual(["A"]);       // reserve 550 > asking 400
  expect(r.no_reserve.map(x => x.title)).toEqual(["C"]);        // no reserve and no starting bid
  expect((await s.get("Item", a.id)).reserve_price).toBe(280);

  r = await applyReserves(db, me, { sale_ref: "liveauctioneers:1", rows, use_start_when_missing: true, apply: true });
  expect(r.updated).toBe(2);
  const A = await s.get("Item", a.id), B = await s.get("Item", b.id);
  expect(A.reserve_price).toBe(550); expect(A.opening_bid).toBe(200);
  expect(B.reserve_price).toBe(400); expect(B.opening_bid).toBe(400);   // no reserve on file: the starting bid was the reserve
  expect((await s.get("Item", c.id)).reserve_price).toBe(140);          // untouched

  const sales = await listSales(db, me);
  expect(sales.sales).toEqual([{ sale_ref: "liveauctioneers:1", sale_title: "Sale one", lots: 3 }]);
  expect(sales.single).toBe(1);
  expect(normLot(" 007 ")).toBe("7");
});
