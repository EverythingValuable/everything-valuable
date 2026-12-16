import { extractObject, parseDescription, fetchDetails } from '../../server/importer.js';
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

test('item API batch with Bio', async () => {
  globalThis.fetch = async (u) => String(u).includes('item-api-prod') ? new Response(JSON.stringify({ data: { itemDetails: [
    { itemId: 184334681, conditionReport: 'No issues noted.', description: '<b>Keywords:</b> Italian Art<br><br><b>Summary:</b> This oil on panel titled <em>"The Painter"</em> is fine.<br><br><b>Bio:</b> Innocenti trained under Mancini.<br><br><i><b>Measurement:</b> Panel: 16.4 x 12.5 in.</i><br><br><b>Category:</b> 10', dimensions: '' },
  ] } })) : new Response('no', { status: 404 });
  const d = await fetchDetails(['184334681']);
  expect(d['184334681'].summary).toBe('This oil on panel titled "The Painter" is fine.\n\nAbout the artist: Innocenti trained under Mancini.');
  expect(d['184334681'].dimensions).toBe('Panel: 16.4 x 12.5 in.');
  expect(d['184334681'].keywords).toBe('Italian Art');
  expect(d['184334681'].condition_notes).toBe('No issues noted.');
});
