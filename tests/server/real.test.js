import { extractObject, parseDescription } from '../../server/importer.js';
import { expect, test } from 'bun:test';
// Exact page text from LiveAuctioneers item 184334445 (JSON-escaped as served)
const page = JSON.parse(String.raw`"<script>{\"itemDetail\":{\"byId\":{\"184334445\":{\"agentId\":null,\"conditionReport\":\"Looks good. Some minor marks. Edges marked due to frame.\",\"description\":\"\\u003Cb\\u003EKeywords:&nbsp;\\u003C\\u002Fb\\u003E\\u003Cspan style=\\\"font-size: 12pt;\\\"\\u003EWinter Landscape, Frozen River\\u003C\\u002Fspan\\u003E\\u003Cbr\\u003E\\u003Cb style=\\\"font-size: 1rem;\\\"\\u003ESummary:\\u003C\\u002Fb\\u003E\\u003Cspan style=\\\"font-size: 1rem;\\\"\\u003E This oil on panel painting, titled \\\"Skating on a Frozen River,\\\" captures a Dutch winter. Though unsigned, it is attributed to Leickert.\\u003C\\u002Fspan\\u003E\\u003Cbr\\u003E\\u003Ci style=\\\"font-size: 1rem;\\\"\\u003E\\u003Cb\\u003EMeasurement:\\u003C\\u002Fb\\u003E Art: 11 3\\u002F4 x 15 3\\u002F4 in. (29.8 x 40 cm.), Frame: 17 3\\u002F4 x 21 3\\u002F4 in.\\u003C\\u002Fi\\u003E\\u003Cbr\\u003E\\u003Cb\\u003ECategory:\\u003C\\u002Fb\\u003E 10\",\"dimensions\":\"\",\"itemId\":184334445,\"shippingDimensions\":\"18 x 22 x 4 in\",\"weight\":\"\"}},\"loaded\":{}}}</script>"`);
test('real LiveAuctioneers description', () => {
  const d = extractObject(page, '"itemDetail":{"byId":{"184334445":');
  expect(d.conditionReport).toBe('Looks good. Some minor marks. Edges marked due to frame.');
  const p = parseDescription(d.description);
  expect(p.keywords).toBe('Winter Landscape, Frozen River');
  expect(p.summary).toBe('This oil on panel painting, titled "Skating on a Frozen River," captures a Dutch winter. Though unsigned, it is attributed to Leickert.');
  expect(p.measurement).toBe('Art: 11 3/4 x 15 3/4 in. (29.8 x 40 cm.), Frame: 17 3/4 x 21 3/4 in.');
  expect(p.category).toBe('10');
});
