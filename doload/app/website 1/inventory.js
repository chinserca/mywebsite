(async function () {
  await window.HawkCatalogReady;
  'use strict';
  const $ = id => document.getElementById(id);
  const { node, money, products, api } = window.Hawk;
  let busy = false;
  function message(text) { $('inventoryMessage').textContent = text; }
  function render() {
    const list = $('inventoryList'); list.replaceChildren();
    if (!window.Hawk.user) {
      $('inventoryIdentity').textContent = 'Log in or create an account to start your inventory.';
      list.append(node('p','Your picks are saved separately for each account in this browser.'));
      $('inventoryTotal').textContent = ''; $('submitInventory').disabled = true; return;
    }
    const user = window.Hawk.user;
    const meta = user.user_metadata || {};
    $('inventoryIdentity').textContent = [meta.name || 'Add your name',user.email,'Grade ' + (meta.grade || '—'),'Class ' + (meta.class_name || '—')].join(' · ');
    const cart = window.Hawk.readCart();
    if (!cart.length) list.append(node('p','Your inventory is empty. Head back to the collection and add a print you like.'));
    let total = 0;
    for (const item of cart) {
      const product = products.find(p => p.id === item.id); if (!product) continue;
      total += product.price * item.quantity;
      const row = node('article',undefined,'inventory-row');
      const description = node('div'); description.append(node('h3',product.name),node('p',money(product.price) + ' each'));
      const quantity = node('input'); quantity.type = 'number'; quantity.min = '1'; quantity.max = '15'; quantity.step = '1'; quantity.value = item.quantity;
      quantity.setAttribute('aria-label','Quantity for ' + product.name); quantity.disabled = busy;
      quantity.addEventListener('change', () => {
        const next = Number(quantity.value), items = window.Hawk.readCart();
        if (!Number.isInteger(next) || next < 1 || next > 15 || items.reduce((sum,x) => sum + (x.id === item.id ? next : x.quantity),0) > 15) { message('Choose a whole quantity from 1 to 15, with no more than 15 items in total.'); render(); return; }
        items.find(x => x.id === item.id).quantity = next;
        try { window.Hawk.writeCart(items); message(''); } catch { message('Your browser couldn’t save that change.'); render(); }
      });
      const remove = node('button','Remove from inventory','account-button'); remove.type = 'button'; remove.disabled = busy;
      remove.setAttribute('aria-label','Remove ' + product.name + ' from inventory');
      remove.addEventListener('click', () => { try { window.Hawk.writeCart(window.Hawk.readCart().filter(x => x.id !== item.id)); message('Item removed.'); } catch { message('Your browser couldn’t save that change.'); } });
      row.append(description,quantity,node('strong',money(product.price*item.quantity)),remove); list.append(row);
    }
    $('inventoryTotal').textContent = 'Total: ' + money(total);
    const capacity = window.Hawk.capacity;
    let pending;
    try { pending = JSON.parse(localStorage.getItem('hawk-pending-order:'+user.id) || 'null'); } catch {}
    const retry = pending && pending.week === capacity?.week && pending.snapshot === JSON.stringify(cart);
    $('submitInventory').disabled = busy || !cart.length || !capacity || (capacity.remaining === 0 && !retry);
    $('submitInventory').textContent = retry && capacity?.remaining === 0 ? 'Reopen / retry reserved order' : 'Submit inventory';
  }
  $('editProfile').addEventListener('click', async () => { try { await window.HawkAuth.requireUser(); window.HawkAuth.open('profile',$('editProfile')); } catch (error) { message(error.message); } });
  $('inventoryForm').addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !event.currentTarget.reportValidity()) return;
    busy = true; render(); message('Preparing your order email…');
    try {
      const user = await window.HawkAuth.requireUser();
      const items = window.Hawk.readCart(); if (!items.length) throw new Error('Add a print to your inventory first.');
      const capacity = await window.Hawk.refreshCapacity();
      const storageKey = 'hawk-pending-order:' + user.id;
      let pending;
      try { pending = JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { pending = null; }
      const snapshot = JSON.stringify(items);
      if (!pending || pending.snapshot !== snapshot || pending.week !== capacity.week) { pending = { id: crypto.randomUUID(), snapshot, week: capacity.week }; localStorage.setItem(storageKey,JSON.stringify(pending)); }
      const result = await api('prepare-order',{ id: pending.id, week: pending.week, items, terms: '2026-11-29', accepted: true },true);
      window.Hawk.setCapacity(result.capacity);
      const mailto = 'mailto:' + result.to + '?subject=' + encodeURIComponent(result.subject) + '&body=' + encodeURIComponent(result.body);
      const gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(result.to) + '&su=' + encodeURIComponent(result.subject) + '&body=' + encodeURIComponent(result.body);
      $('emailDraft').hidden = false;
      $('emailDraftText').value = 'To: ' + result.to + '\nSubject: ' + result.subject + '\n\n' + result.body;
      $('openEmail').href = mailto; $('openGmail').href = gmail;
      message('Your spots are reserved. Your email is ready. Review it and click Send in your email app or Gmail. Nothing has been sent by this website. Your inventory is kept until you clear it.');
      $('emailDraft').scrollIntoView({ behavior: 'smooth',block: 'center' });
      window.location.href = mailto;
    } catch (error) { message(error.message + ' Your inventory has been kept.'); await window.Hawk.refreshCapacity().catch(() => {}); }
    finally { busy = false; render(); }
  });
  window.addEventListener('hawk:auth', () => { $('emailDraft').hidden = true; $('emailDraftText').value = ''; render(); });
  window.addEventListener('hawk:profile', () => { $('emailDraft').hidden = true; render(); });
  window.addEventListener('hawk:cart', () => { $('emailDraft').hidden = true; $('emailDraftText').value = ''; render(); });
  window.addEventListener('hawk:capacity',render);
  window.HawkAuth.ready.then(render);
  $('clearAfterEmail').addEventListener('click', () => { try { window.Hawk.writeCart([]); localStorage.removeItem('hawk-pending-order:' + window.Hawk.user.id); $('emailDraft').hidden = true; $('acceptTerms').checked = false; message('Your inventory is cleared.'); } catch { message('Your browser couldn’t clear the inventory.'); } });
})();
