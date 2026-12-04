--[[
  Minimal JSON encode/decode for Lightroom's Lua 5.1.
  Enough for the site's API: objects, arrays, strings (with \u escapes),
  numbers, booleans and null (decoded as nil).
]]

local JSON = {}

-- ── Encode ──────────────────────────────────────────────────────────────

local escapes = {
  ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f',
  ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t',
}

local function encodeString(s)
  return '"' .. s:gsub('[%c"\\]', function(c)
    return escapes[c] or string.format('\\u%04x', c:byte())
  end) .. '"'
end

local function isArray(t)
  local n = 0
  for k in pairs(t) do
    if type(k) ~= 'number' or k < 1 or math.floor(k) ~= k then return false end
    n = n + 1
  end
  for i = 1, n do
    if t[i] == nil then return false end
  end
  return true
end

local encode

encode = function(v)
  local kind = type(v)
  if kind == 'nil' then
    return 'null'
  elseif kind == 'boolean' then
    return v and 'true' or 'false'
  elseif kind == 'number' then
    if v ~= v or v == math.huge or v == -math.huge then error('JSON: cannot encode ' .. tostring(v)) end
    if math.floor(v) == v and math.abs(v) < 1e15 then return string.format('%d', v) end
    return string.format('%.14g', v)
  elseif kind == 'string' then
    return encodeString(v)
  elseif kind == 'table' then
    local out = {}
    if next(v) ~= nil and isArray(v) then
      for i = 1, #v do out[i] = encode(v[i]) end
      return '[' .. table.concat(out, ',') .. ']'
    end
    for k, val in pairs(v) do
      if type(k) ~= 'string' then error('JSON: object keys must be strings') end
      out[#out + 1] = encodeString(k) .. ':' .. encode(val)
    end
    table.sort(out)
    return '{' .. table.concat(out, ',') .. '}'
  end
  error('JSON: cannot encode a ' .. kind)
end

function JSON.encode(v)
  return encode(v)
end

-- ── Decode ──────────────────────────────────────────────────────────────

local function decodeError(str, i, msg)
  error(string.format('JSON: %s at character %d near %q', msg, i, str:sub(i, i + 20)))
end

local function skip(str, i)
  local _, e = str:find('^[ \n\r\t]*', i)
  return e + 1
end

-- UTF-8 bytes for a code point.
local function utf8char(cp)
  if cp < 0x80 then
    return string.char(cp)
  elseif cp < 0x800 then
    return string.char(0xC0 + math.floor(cp / 0x40), 0x80 + cp % 0x40)
  elseif cp < 0x10000 then
    return string.char(0xE0 + math.floor(cp / 0x1000), 0x80 + math.floor(cp / 0x40) % 0x40, 0x80 + cp % 0x40)
  end
  return string.char(
    0xF0 + math.floor(cp / 0x40000),
    0x80 + math.floor(cp / 0x1000) % 0x40,
    0x80 + math.floor(cp / 0x40) % 0x40,
    0x80 + cp % 0x40
  )
end

local simpleUnescapes = { b = '\b', f = '\f', n = '\n', r = '\r', t = '\t', ['"'] = '"', ['\\'] = '\\', ['/'] = '/' }

local function decodeString(str, i)
  -- str:sub(i, i) is the opening quote
  local out = {}
  local j = i + 1
  while true do
    local c = str:sub(j, j)
    if c == '' then decodeError(str, i, 'unterminated string') end
    if c == '"' then
      return table.concat(out), j + 1
    elseif c == '\\' then
      local esc = str:sub(j + 1, j + 1)
      if simpleUnescapes[esc] then
        out[#out + 1] = simpleUnescapes[esc]
        j = j + 2
      elseif esc == 'u' then
        local hex = str:sub(j + 2, j + 5)
        local cp = tonumber(hex, 16)
        if not cp or #hex ~= 4 then decodeError(str, j, 'bad \\u escape') end
        j = j + 6
        -- Surrogate pair
        if cp >= 0xD800 and cp <= 0xDBFF and str:sub(j, j + 1) == '\\u' then
          local lo = tonumber(str:sub(j + 2, j + 5), 16)
          if lo and lo >= 0xDC00 and lo <= 0xDFFF then
            cp = 0x10000 + (cp - 0xD800) * 0x400 + (lo - 0xDC00)
            j = j + 6
          end
        end
        out[#out + 1] = utf8char(cp)
      else
        decodeError(str, j, 'bad escape')
      end
    else
      local s, e = str:find('^[^"\\]+', j)
      out[#out + 1] = str:sub(s, e)
      j = e + 1
    end
  end
end

local decodeValue

local function decodeArray(str, i)
  local arr, n = {}, 0
  i = skip(str, i + 1)
  if str:sub(i, i) == ']' then return arr, i + 1 end
  while true do
    local v
    v, i = decodeValue(str, i)
    n = n + 1
    arr[n] = v
    i = skip(str, i)
    local c = str:sub(i, i)
    if c == ']' then return arr, i + 1 end
    if c ~= ',' then decodeError(str, i, "expected ',' or ']'") end
    i = skip(str, i + 1)
  end
end

local function decodeObject(str, i)
  local obj = {}
  i = skip(str, i + 1)
  if str:sub(i, i) == '}' then return obj, i + 1 end
  while true do
    if str:sub(i, i) ~= '"' then decodeError(str, i, 'expected a string key') end
    local key
    key, i = decodeString(str, i)
    i = skip(str, i)
    if str:sub(i, i) ~= ':' then decodeError(str, i, "expected ':'") end
    i = skip(str, i + 1)
    local v
    v, i = decodeValue(str, i)
    obj[key] = v
    i = skip(str, i)
    local c = str:sub(i, i)
    if c == '}' then return obj, i + 1 end
    if c ~= ',' then decodeError(str, i, "expected ',' or '}'") end
    i = skip(str, i + 1)
  end
end

decodeValue = function(str, i)
  i = skip(str, i)
  local c = str:sub(i, i)
  if c == '{' then return decodeObject(str, i) end
  if c == '[' then return decodeArray(str, i) end
  if c == '"' then return decodeString(str, i) end
  if str:sub(i, i + 3) == 'true' then return true, i + 4 end
  if str:sub(i, i + 4) == 'false' then return false, i + 5 end
  if str:sub(i, i + 3) == 'null' then return nil, i + 4 end
  local s, e = str:find('^-?%d+%.?%d*[eE]?[-+]?%d*', i)
  if s then
    local n = tonumber(str:sub(s, e))
    if n then return n, e + 1 end
  end
  decodeError(str, i, 'unexpected character')
end

function JSON.decode(str)
  if type(str) ~= 'string' then error('JSON: expected a string to decode') end
  local v, i = decodeValue(str, 1)
  i = skip(str, i)
  if i <= #str then decodeError(str, i, 'trailing characters') end
  return v
end

return JSON
