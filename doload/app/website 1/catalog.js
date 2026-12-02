(function (root) {
  'use strict';
  const products = [
    { id: 'infinity-cube', name: 'Infinity cube', price: 300 },
    { id: 'castle', name: 'Castle', price: 350 },
    { id: 'spiral-big', name: 'Spiral cone · big', price: 400 },
    { id: 'spiral-small', name: 'Spiral cone · small', price: 350 },
    { id: 'hawk-tag', name: 'Hawk backpack tag', price: 350 },
    { id: 'two-sided-word', name: 'Two-sided word', price: 400 }
  ];
  if (typeof module !== 'undefined') module.exports = products;
  else root.HawkCatalog = products;
})(typeof window !== 'undefined' ? window : globalThis);
