// Use the same visible paths as a user. A few secondary links only appear in search.
export async function chooseTool(page,action){
 const catalog=page.locator('#dialog .ltCatalog');
 await catalog.waitFor();
 const query={'rec-sources':'Sources','rec-inventory':'Inventory','tools-plugins':'Plugins','tools-guild':'Agent','cc-admin':'Advanced settings','cc-connections':'connections','devices':'paired devices','queue':'approvals','guide':'replay welcome','widgets':'shortcuts','guide-profile':'my profile'}[action];
 if(query)await catalog.getByRole('searchbox').fill(query);
 const tile=catalog.locator((query?'.ltResults':'.ltBrowse')+' .ltTile[data-act="'+action+'"]');
 const section=tile.locator('xpath=ancestor::details[not(@open)][1]/summary');
 if(await section.count())await section.click();
 await tile.click()
}
