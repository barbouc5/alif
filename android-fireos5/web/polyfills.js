if (typeof Array.prototype.at !== 'function') {
  Object.defineProperty(Array.prototype, 'at', {
    configurable: true,
    writable: true,
    value: function at(index) {
      'use strict';
      if (this == null) throw new TypeError('Array.prototype.at requires an object');
      const items = Object(this);
      const length = Math.min(Math.max(Math.trunc(+items.length) || 0, 0), Number.MAX_SAFE_INTEGER);
      const offset = Math.trunc(+index) || 0;
      const position = offset < 0 ? length + offset : offset;
      return position >= 0 && position < length ? items[position] : undefined;
    },
  });
}

if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    configurable: true,
    writable: true,
    value: function hasOwn(object, key) {
      return Object.prototype.hasOwnProperty.call(object, key);
    },
  });
}
