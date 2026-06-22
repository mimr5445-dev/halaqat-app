(function () {
  'use strict';

  var DB_NAME = 'halaqat-catalog';
  var DB_VERSION = 1;
  var _db = null;

  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var d = e.target.result;
        if (!d.objectStoreNames.contains('portals')) {
          var p = d.createObjectStore('portals', { keyPath: 'id' });
          p.createIndex('createdAt', 'createdAt');
        }
        if (!d.objectStoreNames.contains('episodes')) {
          var ep = d.createObjectStore('episodes', { keyPath: 'id' });
          ep.createIndex('portalId', 'portalId');
          ep.createIndex('createdAt', 'createdAt');
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function getDB() {
    if (_db) { return Promise.resolve(_db); }
    return openDB().then(function (d) { _db = d; return d; });
  }

  function reqP(r) {
    return new Promise(function (res, rej) {
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }

  function withStore(name, mode) {
    return getDB().then(function (d) {
      return d.transaction(name, mode).objectStore(name);
    });
  }

  var api = {
    all: function (store) {
      return withStore(store, 'readonly').then(function (s) { return reqP(s.getAll()); });
    },
    byIndex: function (store, index, val) {
      return withStore(store, 'readonly').then(function (s) { return reqP(s.index(index).getAll(val)); });
    },
    countIndex: function (store, index, val) {
      return withStore(store, 'readonly').then(function (s) { return reqP(s.index(index).count(val)); });
    },
    get: function (store, id) {
      return withStore(store, 'readonly').then(function (s) { return reqP(s.get(id)); });
    },
    put: function (store, obj) {
      return withStore(store, 'readwrite').then(function (s) { return reqP(s.put(obj)); }).then(function () { return obj; });
    },
    del: function (store, id) {
      return withStore(store, 'readwrite').then(function (s) { return reqP(s.delete(id)); });
    },
    clear: function (store) {
      return withStore(store, 'readwrite').then(function (s) { return reqP(s.clear()); });
    }
  };

  window.HalaqatDB = api;
})();
