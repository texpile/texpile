-- A macro's parameter text, read back from its meaning: a space as 10 and anything else 12. A meaning shows no
-- catcodes, so letters (11 when written, 12 out of \tl_to_str) are tried until \ifx finds the same macro.
return function(T)
	local PREFIX = "texpiletele@"
	-- glossaries delimits by a glossary's name, so a word is common; past this many letters the point is refused
	local MAX_LETTERS = 12

	local name_set
	local function hash_has(nm)
		-- an undefined name too, without walking the hash; a LuaTeX that ignores the flag walks it
		if token.is_defined(nm, true) then return true end
		if not name_set or name_set.count ~= status.cs_count then
			name_set = { count = status.cs_count, s = {} }
			for k, v in pairs(tex.hashtokens()) do
				local n = type(k) == "string" and k or v
				if type(n) == "string" then name_set.s[n] = true end
			end
		end
		return name_set.s[nm]
	end

	-- a control sequence in a meaning: a name of several characters, or one character (after a letter TeX printed a space)
	local function read_cs(txt, i)
		local rest = txt:sub(i + 1)
		local sp = rest:find(" ", 1, true)
		local word = sp and rest:sub(1, sp - 1) or rest
		if sp and utf8.len(word) and utf8.len(word) > 1 and hash_has(word) then return word, i + 1 + #word + 1 end
		local ch = rest:match("^[%z\1-\127\194-\244][\128-\191]*")
		if not ch then return nil end
		local at = i + 1 + #ch
		if ch:match("^%a$") and rest:sub(#ch + 1, #ch + 1) == " " then at = at + 1 end
		return ch, at
	end

	-- items, and the positions of the letters among them
	local function param_items(ptxt)
		local items, letters, i = {}, {}, 1
		while i <= #ptxt do
			local c = ptxt:sub(i, i)
			if c == "#" then
				local d = ptxt:sub(i + 1, i + 1)
				if not d:match("%d") then return nil end
				items[#items + 1] = { -1, tonumber(d) }
				i = i + 2
			elseif c == "\\" then
				local cs, at = read_cs(ptxt, i)
				if not cs then return nil end
				items[#items + 1] = cs
				i = at
			else
				local ch = ptxt:match("^[%z\1-\127\194-\244][\128-\191]*", i)
				if ch:match("^%a$") then letters[#letters + 1] = #items + 1 end
				-- a brace ending the parameter text is TeX's #{
				if ch == "{" and i + #ch > #ptxt then items[#items + 1] = { -2 }
				else items[#items + 1] = { ch == " " and 10 or 12, utf8.codepoint(ch) } end
				i = i + #ch
			end
		end
		return items, letters
	end

	-- the body as tokens a \def takes, guessing each character's catcode; a wrong guess only fails the \ifx
	local CATS = { [" "] = 10, ["{"] = 1, ["}"] = 2, ["$"] = 3, ["&"] = 4, ["^"] = 7, ["_"] = 8 }
	local HASH = token.new(35, 6)
	local function body_tokens(btxt)
		local out, i = {}, 1
		while i <= #btxt do
			local c = btxt:sub(i, i)
			if c == "#" then
				local d = btxt:sub(i + 1, i + 1)
				if d == "#" then out[#out + 1], out[#out + 2] = HASH, HASH
				elseif d:match("%d") then out[#out + 1], out[#out + 2] = HASH, token.new(d:byte(), 12)
				else return nil end
				i = i + 2
			elseif c == "\\" then
				local cs, at = read_cs(btxt, i)
				if not cs then return nil end
				out[#out + 1] = utf8.len(cs) > 1 and token.create(cs) or T.single_cs(cs)
				i = at
			else
				local ch = btxt:match("^[%z\1-\127\194-\244][\128-\191]*", i)
				local cp = utf8.codepoint(ch)
				if ch == "~" then out[#out + 1] = token.create(cp, 13)
				else
					local cat = CATS[ch] or tex.getcatcode(cp)
					out[#out + 1] = token.new(cp, (cat == 1 or cat == 2 or cat == 3 or cat == 4 or cat == 7 or cat == 8 or cat == 10 or cat == 11) and cat or 12)
				end
				i = i + #ch
			end
		end
		return out
	end

	local CAND = PREFIX .. "cand"
	token.set_macro(CAND, "", "global")
	local same
	local SAME_ID = luatexbase.new_luafunction(PREFIX .. "same")
	lua.get_functions_table()[SAME_ID] = function() same = true end
	token.set_lua(PREFIX .. "same", SAME_ID, "global")
	local LB, RB = token.new(123, 1), token.new(125, 2)

	-- defines the candidate and asks \ifx; nothing is expanded, so a wrong guess cannot read on into the document
	local function same_macro(nm, tk, items, body)
		local P = T.prim_token
		local seq = { P("global") }
		if tk.cmdname:find("long") then seq[#seq + 1] = P("long") end
		if tk.protected then seq[#seq + 1] = P("protected") end
		seq[#seq + 1] = P("def")
		seq[#seq + 1] = token.create(CAND)
		for _, x in ipairs(items) do
			if type(x) == "table" and x[1] == -1 then
				seq[#seq + 1] = HASH
				seq[#seq + 1] = token.new(48 + x[2], 12)
			elseif type(x) == "table" and x[1] == -2 then seq[#seq + 1] = HASH
			else seq[#seq + 1] = T.token_of(x) end
		end
		seq[#seq + 1] = LB
		for _, t in ipairs(body) do seq[#seq + 1] = t end
		seq[#seq + 1] = RB
		same = false
		tex.runtoks(function()
			tex.sprint(seq)
			tex.sprint({ P("ifx"), token.create(CAND), token.create(nm), token.create(PREFIX .. "same"), P("fi") })
		end)
		return same
	end

	-- every letter 11, every letter 12, then each mix while there are few
	local function letter_cats(n)
		local out = { {}, {} }
		for i = 1, n do out[1][i], out[2][i] = 11, 12 end
		if n <= 6 then
			for mask = 1, (1 << n) - 2 do
				local cats = {}
				for i = 1, n do cats[i] = (mask >> (i - 1)) & 1 == 1 and 12 or 11 end
				out[#out + 1] = cats
			end
		end
		return out
	end

	-- the items of `nm`'s parameter text with the catcodes TeX holds; nil and why when they cannot be told
	function T.param_text(nm, tk, meaning)
		local ptxt = meaning:match("^(.-)%->") or ""
		if ptxt == "" then return {} end
		local items, letters = param_items(ptxt)
		if not items then return nil end
		if #letters == 0 then return items end
		local refused = "letters delimit a parameter of " .. nm
		local body = #letters <= MAX_LETTERS and body_tokens(meaning:sub(#ptxt + 3))
		if not body then return nil, refused end
		-- an \outer name inside a \def is an error
		for _, t in ipairs(body) do if t.cmdname:find("outer") then return nil, refused end end
		for _, x in ipairs(items) do if type(x) == "string" and hash_has(x) and token.create(x).cmdname:find("outer") then return nil, refused end end
		for _, cats in ipairs(letter_cats(#letters)) do
			for i, at in ipairs(letters) do items[at][1] = cats[i] end
			if same_macro(nm, tk, items, body) then return items end
		end
		return nil, refused
	end
end
