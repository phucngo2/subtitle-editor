-- Aegisub automation prelude, shared by the Fengari (web) and Lua 5.1 (desktop) runtimes.
-- The host provides __host_input() (returns JSON), __host_output(json) (stores the result) and
-- __host_media(kind, from, count) (returns comma-separated numbers: "peaks", "frames" or "samples",
-- zero-based).

local CANCEL = "__aegisub_cancel__"

unpack = unpack or table.unpack
loadstring = loadstring or load

local function utf8_char(code)
  if code < 0x80 then return string.char(code) end
  if code < 0x800 then
    return string.char(0xC0 + math.floor(code / 64), 0x80 + code % 64)
  end
  return string.char(
    0xE0 + math.floor(code / 4096),
    0x80 + math.floor(code / 64) % 64,
    0x80 + code % 64
  )
end

local decode_value

local function skip(s, i)
  return string.find(s, "[^ \t\r\n]", i) or (#s + 1)
end

local ESCAPES = { n = "\n", t = "\t", r = "\r", b = "\b", f = "\f" }

local function decode_string(s, i)
  local out = {}
  i = i + 1
  while true do
    local p = string.find(s, '["\\]', i)
    if not p then error("unterminated JSON string", 0) end
    out[#out + 1] = string.sub(s, i, p - 1)
    if string.sub(s, p, p) == '"' then
      return table.concat(out), p + 1
    end
    local e = string.sub(s, p + 1, p + 1)
    if e == "u" then
      out[#out + 1] = utf8_char(tonumber(string.sub(s, p + 2, p + 5), 16))
      i = p + 6
    else
      out[#out + 1] = ESCAPES[e] or e
      i = p + 2
    end
  end
end

decode_value = function(s, i)
  i = skip(s, i)
  local c = string.sub(s, i, i)
  if c == "{" then
    local obj = {}
    i = skip(s, i + 1)
    if string.sub(s, i, i) == "}" then return obj, i + 1 end
    while true do
      local key, value
      key, i = decode_string(s, skip(s, i))
      value, i = decode_value(s, skip(s, i) + 1)
      obj[key] = value
      i = skip(s, i)
      if string.sub(s, i, i) == "}" then return obj, i + 1 end
      i = i + 1
    end
  elseif c == "[" then
    local arr, n = {}, 0
    i = skip(s, i + 1)
    if string.sub(s, i, i) == "]" then return arr, i + 1 end
    while true do
      local value
      value, i = decode_value(s, i)
      n = n + 1
      arr[n] = value
      i = skip(s, i)
      if string.sub(s, i, i) == "]" then return arr, i + 1 end
      i = i + 1
    end
  elseif c == '"' then
    return decode_string(s, i)
  elseif string.sub(s, i, i + 3) == "true" then
    return true, i + 4
  elseif string.sub(s, i, i + 4) == "false" then
    return false, i + 5
  elseif string.sub(s, i, i + 3) == "null" then
    return nil, i + 4
  end
  local num = string.match(s, "^-?%d+%.?%d*[eE][-+]?%d+", i)
    or string.match(s, "^-?%d+%.?%d*", i)
  if not num then error("invalid JSON at position " .. i, 0) end
  return tonumber(num), i + #num
end

local function decode(s)
  return (decode_value(s, 1))
end

local function encode_string(s)
  local escaped = string.gsub(s, '[%c"\\]', function(c)
    if c == '"' then return '\\"' end
    if c == "\\" then return "\\\\" end
    if c == "\n" then return "\\n" end
    if c == "\r" then return "\\r" end
    if c == "\t" then return "\\t" end
    return string.format("\\u%04x", string.byte(c))
  end)
  return '"' .. escaped .. '"'
end

local encode

encode = function(v)
  local kind = type(v)
  if kind == "string" then return encode_string(v) end
  if kind == "boolean" then return tostring(v) end
  if kind == "number" then
    if math.floor(v) == v and math.abs(v) < 1e15 then return string.format("%d", v) end
    return string.format("%.12g", v)
  end
  if kind ~= "table" then return "null" end
  if v[1] ~= nil or next(v) == nil then
    local parts = {}
    for i = 1, #v do parts[i] = encode(v[i]) end
    return "[" .. table.concat(parts, ",") .. "]"
  end
  local keys = {}
  for k, value in pairs(v) do
    if type(k) == "string" and type(value) ~= "function" then keys[#keys + 1] = k end
  end
  table.sort(keys)
  local parts = {}
  for i, k in ipairs(keys) do
    parts[i] = encode_string(k) .. ":" .. encode(v[k])
  end
  return "{" .. table.concat(parts, ",") .. "}"
end

-- Per-run state, filled by __load() before a macro runs.
local entries = {}
local log = {}
local subs = {}
local selected = {}
local active = 1
local fps = nil
local info = {}
local styles = {}
local video = nil
local audio = nil
local frame_count = 0
local dialog_answers = {}
local dialog_next = 1
local pending_dialog = nil
local file_answers = {}
local file_next = 1
-- Text of each file the user picked, keyed by path. The host fills this before a run.
local input_files = {}
-- Paths returned by aegisub.dialog.save in this run. write_file only writes to these.
local saved_paths = {}
local files_written = {}
local SAMPLE_RATE = 8000

-- Media is read through the host in chunks, so large arrays never pass through the JSON decoder.
local function media_values(kind, from, count)
  local out = {}
  for value in string.gmatch(__host_media(kind, from, count), "[^,]+") do
    out[#out + 1] = tonumber(value)
  end
  return out
end

local function frame_ms(index)
  return media_values("frames", index, 1)[1]
end

-- Real frame times when the video is variable frame rate, otherwise the constant frame rate.
local function frame_from_ms(ms)
  if frame_count == 0 then
    if not fps then return nil end
    return math.floor(ms * fps / 1000)
  end
  if ms < frame_ms(0) then return 0 end
  local lo, hi = 0, frame_count - 1
  while lo < hi do
    local mid = math.floor((lo + hi + 1) / 2)
    if frame_ms(mid) <= ms then lo = mid else hi = mid - 1 end
  end
  return lo
end

local function ms_from_frame(frame)
  if frame_count == 0 then
    if not fps then return nil end
    return math.floor(frame * 1000 / fps + 0.5)
  end
  if frame < 0 or frame >= frame_count then return nil end
  return frame_ms(frame)
end

local function debug_out(...)
  local count = select("#", ...)
  local args = { ... }
  local first = 1
  if type(args[1]) == "number" and count > 1 then first = 2 end
  local parts = {}
  for i = first, count do parts[#parts + 1] = tostring(args[i]) end
  log[#log + 1] = table.concat(parts, " ")
end

aegisub = {}
aegisub.register_macro = function(name, description, fn, validate)
  entries[#entries + 1] = { kind = "macro", name = name, description = description or "", fn = fn, validate = validate }
end
aegisub.register_filter = function(name, description, priority, fn)
  entries[#entries + 1] = { kind = "filter", name = name, description = description or "", priority = priority or 0, fn = fn }
end

-- Dialogs are replayed. The first display() call with no recorded answer stops the run and the
-- host shows the form. The host then runs the macro again with the answer appended, so the macro
-- sees the same answers at each step without blocking. Macros must be deterministic for this.
-- File pickers replay the same way: the answer is { value = path } or {} when cancelled.
local PENDING = "__aegisub_pending_dialog__"

local function file_dialog(request)
  local answer = file_answers[file_next]
  if answer then
    file_next = file_next + 1
    return answer.value
  end
  pending_dialog = request
  error(PENDING, 0)
end

aegisub.dialog = {
  display = function(controls, buttons)
    local answer = dialog_answers[dialog_next]
    if answer then
      dialog_next = dialog_next + 1
      return answer.button, answer.results or {}
    end
    pending_dialog = {
      kind = "config",
      controls = controls or {},
      buttons = buttons or { "Ok", "Cancel" },
    }
    error(PENDING, 0)
  end,
  -- Returns nil (cancelled), a path, or a table of paths when allow_multiple is true.
  open = function(title, default_dir, default_file, wildcards, allow_multiple, must_exist)
    return file_dialog({
      kind = "open",
      title = title or "",
      default_dir = default_dir or "",
      default_file = default_file or "",
      wildcards = wildcards or "",
      allow_multiple = allow_multiple == true,
      must_exist = must_exist ~= false,
    })
  end,
  -- Returns nil (cancelled) or the path to save to.
  save = function(title, default_dir, default_file, wildcards)
    local path = file_dialog({
      kind = "save",
      title = title or "",
      default_dir = default_dir or "",
      default_file = default_file or "",
      wildcards = wildcards or "",
    })
    if path then saved_paths[path] = true end
    return path
  end,
}

-- Reads a file the user picked with aegisub.dialog.open. Returns nil and a message otherwise.
aegisub.read_file = function(path)
  local text = input_files[path]
  if text == nil then
    return nil, "only files picked with aegisub.dialog.open can be read: " .. tostring(path)
  end
  return text
end
-- Queues text for the file the user chose with aegisub.dialog.save. The host writes it when the
-- user applies the macro's output.
aegisub.write_file = function(path, text)
  if not saved_paths[path] then
    error("write_file only writes to a path chosen with aegisub.dialog.save: " .. tostring(path), 0)
  end
  files_written[#files_written + 1] = { path = path, text = tostring(text) }
  return true
end
aegisub.cancel = function()
  error(CANCEL, 0)
end
aegisub.set_undo_point = function() end
aegisub.progress = {
  title = function() end,
  task = function() end,
  set = function() end,
  is_cancelled = function() return false end,
}
aegisub.debug = { out = debug_out }
aegisub.log = function(fmt, ...)
  log[#log + 1] = string.format(fmt, ...)
end
aegisub.frame_from_ms = frame_from_ms
aegisub.ms_from_frame = ms_from_frame

-- Video size in pixels, or nil when no video is loaded.
aegisub.video_size = function()
  if not video then return nil end
  return video.width, video.height
end

-- Waveform peaks (0 to 1) for a time range, one value per 1/peaks_per_second of audio.
-- This is the waveform the editor draws. Use audio_samples for the PCM data.
aegisub.audio_peaks = function(start_ms, end_ms)
  if not audio then return {} end
  local per_second = audio.peaks_per_second
  local first = math.max(0, math.floor(start_ms * per_second / 1000))
  local last = math.min(audio.count - 1, math.floor(end_ms * per_second / 1000))
  if last < first then return {} end
  return media_values("peaks", first, last - first + 1)
end

-- Mono PCM samples (-32768 to 32767) for a time range, at aegisub.audio_sample_rate() Hz.
-- Desktop and web resample the audio with different filters, so values can differ slightly.
aegisub.audio_sample_rate = function() return SAMPLE_RATE end
aegisub.audio_samples = function(start_ms, end_ms)
  local first = math.max(0, math.floor(start_ms * SAMPLE_RATE / 1000))
  local last = math.floor(end_ms * SAMPLE_RATE / 1000)
  if last < first then return {} end
  return media_values("samples", first, last - first + 1)
end
aegisub.audio_duration_ms = function()
  if not audio then return 0 end
  return math.floor(audio.count * 1000 / audio.peaks_per_second)
end


-- karaskel subset: collect_head and preproc_line, the helpers most scripts use.
karaskel = {}
karaskel.collect_head = function()
  local meta = {
    res_x = tonumber(info.PlayResX) or 384,
    res_y = tonumber(info.PlayResY) or 288,
    wrap_style = tonumber(info.WrapStyle) or 0,
    scaled_border_and_shadow = info.ScaledBorderAndShadow == "yes",
  }
  return meta, styles
end
karaskel.preproc_line = function(_, line_styles, line)
  line.duration = line.end_time - line.start_time
  line.styleref = line_styles[line.style]
  return line
end

require = function(name)
  if name == "karaskel" then return karaskel end
  error("module '" .. tostring(name) .. "' is not available", 0)
end

-- Aegisub's subs object: an array of lines plus append/insert/delete methods.
local function bind_subs()
  subs.append = function(...)
    local args = { ... }
    for i = 1, select("#", ...) do subs[#subs + 1] = args[i] end
  end
  subs.insert = function(index, line)
    table.insert(subs, index, line)
  end
  subs.delete = function(...)
    local indexes = { ... }
    table.sort(indexes, function(a, b) return a > b end)
    for _, index in ipairs(indexes) do table.remove(subs, index) end
  end
end

-- Loads the host input: script lines in order, the selected line ids, frame rate, media info and
-- recorded dialog answers.
__load = function()
  local input = decode(__host_input())
  fps = input.fps
  video = input.video
  audio = input.audio
  frame_count = input.frame_count or 0
  dialog_answers = input.dialogs or {}
  dialog_next = 1
  file_answers = input.file_dialogs or {}
  file_next = 1
  input_files = input.files or {}
  saved_paths = {}
  files_written = {}
  local selected_ids = {}
  for _, id in ipairs(input.selected or {}) do selected_ids[id] = true end

  subs = {}
  styles = {}
  info = {}
  selected = {}
  for i, line in ipairs(input.lines or {}) do
    subs[i] = line
    if line.class == "info" then
      info[line.key] = line.value
    elseif line.class == "style" then
      styles[line.name] = line
    elseif line.class == "dialogue" and selected_ids[line.id] then
      selected[#selected + 1] = i
    end
  end
  bind_subs()
  active = selected[1] or 1
end

-- Runs an entry by index, or lists the entries when index is nil. Each entry has a kind ("macro" or
-- "filter"); the host passes the same index it received from the listing.
__main = function(index)
  if index == nil then
    local listed = { entries = {} }
    for i, e in ipairs(entries) do
      listed.entries[i] = { name = e.name, description = e.description, kind = e.kind, priority = e.priority }
    end
    __host_output(encode(listed))
    return
  end

  local e = entries[index]
  if not e then error("Macro " .. tostring(index) .. " not found", 0) end
  local ok, err
  if e.kind == "filter" then
    ok, err = pcall(e.fn, subs, {})
  else
    ok, err = pcall(e.fn, subs, selected, active)
  end
  if not ok then
    if err == CANCEL then
      __host_output(encode({ cancelled = true, log = log }))
      return
    end
    if err == PENDING then
      __host_output(encode({ pending_dialog = pending_dialog, log = log }))
      return
    end
    error(err, 0)
  end

  local selected_ids = {}
  for _, i in ipairs(selected) do
    if subs[i] and subs[i].id then selected_ids[#selected_ids + 1] = subs[i].id end
  end
  __host_output(encode({
    lines = subs,
    selected = selected_ids,
    log = log,
    files_written = files_written,
  }))
end

