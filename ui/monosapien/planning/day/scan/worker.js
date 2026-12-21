// This script runs in a temporary, offline worker alongside the bundled OCR core.
self.onmessage = async ({data}) => {
  try {
    const core = await TesseractCore({printErr:()=>{}});
    core.FS.writeFile('/eng.traineddata',new Uint8Array(data.english));
    core.FS.writeFile('/input',new Uint8Array(data.card));
    const api = new core.TessBaseAPI();
    if (api.Init(null,'eng',1,undefined) !== 0) throw Error('Could not initialise card reader.');
    if (api.SetImageFile(1,0) !== 0) throw Error('Could not read this photograph.');
    api.SetVariable('user_defined_dpi','250');
    api.SetVariable('tessedit_pageseg_mode','11');
    api.Recognize(null);
    let text = api.GetUTF8Text().trim();
    // A compact card can be easier to read as a single text block.
    if (!text.includes('@') || text.length < 20) {
      api.SetVariable('tessedit_pageseg_mode','6');
      api.SetImageFile(1,0);
      api.Recognize(null);
      const extra = api.GetUTF8Text().trim();
      if (extra.includes('@') || extra.length > text.length) text = extra;
    }
    api.End();
    postMessage({text});
  } catch(error) {
    postMessage({error:String(error)});
  }
};
