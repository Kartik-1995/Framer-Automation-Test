import "dotenv/config"
import { createInterface } from "readline"
import { connect } from "framer-api"

const rl = createInterface({ input: process.stdin, output: process.stdout })

function ask(question, defaultVal = "") {
    const prompt = defaultVal ? `${question} [${defaultVal}]: ` : `${question}: `
    return new Promise((resolve) => {
        rl.question(prompt, (answer) => resolve(answer.trim() || defaultVal))
    })
}

/** Framer API has a 90s connection timeout; we batch addItems to stay under it. */
const ADD_ITEMS_BATCH_SIZE = 25
const BATCH_DELAY_MS = 1500

/** Parse Airtable URL to get base ID and table ID. e.g. airtable.com/appy5iHbPlhMsBGn3/tbl2KeKEoa1yWyTTY/... */
function parseAirtableUrl(url) {
    const trimmed = url.trim()
    const match = trimmed.match(/airtable\.com\/(app[a-zA-Z0-9]+)\/(tbl[a-zA-Z0-9]+)/)
    if (match) return { baseId: match[1], tableId: match[2] }
    return null
}

function slugify(s) {
    if (s == null || s === "") return ""
    const str = String(s).trim().toLowerCase()
    return str
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "item"
}

/** Build mapping: Airtable field name -> { framerFieldId, framerFieldType }. Matches by name (case-insensitive). */
function buildFieldMapping(framerFields, airtableFieldNames) {
    const norm = (n) => (n || "").trim().toLowerCase()
    const map = {}
    for (const f of framerFields) {
        const fn = norm(f.name)
        const match = airtableFieldNames.find((a) => norm(a) === fn)
        if (match) map[match] = { framerFieldId: f.id, framerFieldType: f.type }
    }
    return map
}

/** Fetch all Airtable records (paginated). */
async function fetchAllAirtableRecords(baseId, tableId, apiKey) {
    const records = []
    let offset = null
    const tableParam = encodeURIComponent(tableId)
    do {
        const url = offset
            ? `https://api.airtable.com/v0/${baseId}/${tableParam}?offset=${offset}`
            : `https://api.airtable.com/v0/${baseId}/${tableParam}`
        const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } })
        if (!res.ok) throw new Error(`Airtable API ${res.status}: ${await res.text()}`)
        const data = await res.json()
        records.push(...(data.records || []))
        offset = data.offset || null
    } while (offset)
    return records
}

/** Infer Framer field type from Airtable value (for new managed collection). */
function inferFieldType(val) {
    if (val == null) return "string"
    if (typeof val === "number") return "number"
    if (typeof val === "boolean") return "boolean"
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val)) return "date"
    if (Array.isArray(val) && val[0]?.url) return "image"
    if (typeof val === "string" && /^https?:\/\//.test(val)) return "link"
    return "string"
}

/** Build setFields payload for a new managed collection from Airtable field names and sample record. */
function managedFieldsFromAirtable(airtableFieldNames, sampleRecord) {
    const fields = []
    for (const name of airtableFieldNames) {
        const id = "airtable_" + slugify(name).replace(/-/g, "_").slice(0, 50)
        const val = sampleRecord?.fields?.[name]
        const type = inferFieldType(val)
        fields.push({ id, name, type })
    }
    return fields
}

/** Convert Airtable value to Framer field entry { type, value } for addItems fieldData. */
function toFramerFieldEntry(airtableValue, framerType) {
    if (airtableValue == null || airtableValue === "") {
        if (framerType === "string" || framerType === "formattedText" || framerType === "link") return { type: framerType, value: "" }
        if (framerType === "number") return { type: "number", value: 0 }
        if (framerType === "date") return { type: "date", value: null }
        if (framerType === "image") return { type: "image", value: null }
        return null
    }
    switch (framerType) {
        case "string":
        case "formattedText":
        case "link":
            return { type: framerType, value: String(airtableValue) }
        case "number":
            return { type: "number", value: Number(airtableValue) }
        case "boolean":
            return { type: "boolean", value: Boolean(airtableValue) }
        case "date": {
            const v = airtableValue
            if (typeof v === "string") return { type: "date", value: v }
            if (v && typeof v === "object" && v.seconds) return { type: "date", value: new Date(v.seconds * 1000).toISOString() }
            return { type: "date", value: String(v) }
        }
        case "image": {
            if (Array.isArray(airtableValue) && airtableValue[0]?.url) return { type: "image", value: airtableValue[0].url }
            if (typeof airtableValue === "string" && /^https?:\/\//.test(airtableValue)) return { type: "image", value: airtableValue }
            return { type: "image", value: null }
        }
        default:
            return { type: "string", value: String(airtableValue) }
    }
}

async function main() {
    console.log("\n--- Airtable → Framer sync (test)\n")

    // --- Airtable details ---
    console.log("Airtable")
    const airtableUrlInput = await ask("  Paste Airtable table URL (or leave blank to enter Base ID + Table)", process.env.AIRTABLE_TABLE_URL || "")
    let airtableBaseId = process.env.AIRTABLE_BASE_ID || ""
    let airtableTable = process.env.AIRTABLE_TABLE_NAME || ""

    if (airtableUrlInput) {
        const parsed = parseAirtableUrl(airtableUrlInput)
        if (parsed) {
            airtableBaseId = parsed.baseId
            airtableTable = parsed.tableId
            console.log("  → Base ID:", airtableBaseId, " Table ID:", airtableTable)
        } else {
            console.log("  Could not parse URL; falling back to separate inputs.")
        }
    }
    if (!airtableBaseId) {
        airtableBaseId = await ask("  Airtable Base ID (appXXXX...)", "")
        if (!airtableBaseId) {
            console.error("  Base ID is required.")
            rl.close()
            process.exit(1)
        }
    }
    if (!airtableTable) {
        airtableTable = await ask("  Airtable Table name or ID (e.g. Table 1 or tblXXXX)", "")
        if (!airtableTable) {
            console.error("  Table name or ID is required.")
            rl.close()
            process.exit(1)
        }
    }

    const airtableToken = process.env.AIRTABLE_TOKEN || process.env.AIRTABLE_API_KEY || process.env.AIRTABLE_PAT || ""
    const airtableTokenInput = await ask("  Airtable API key / Personal Access Token (leave blank to use .env)", airtableToken)
    const airtableApiKey = airtableTokenInput || airtableToken
    if (!airtableApiKey) {
        console.error("  Airtable API key is required. Set AIRTABLE_TOKEN (or AIRTABLE_API_KEY) in .env.")
        rl.close()
        process.exit(1)
    }

    // --- Framer connection ---
    const projectUrl = process.env.FRAMER_PROJECT_URL || "https://framer.com/projects/Appleseed-copy--rN7yoWlem8QQYMoBwfgo-hMTOG?node=augiA20Il"
    const framerApiKey = process.env.FRAMER_API_KEY
    if (!framerApiKey) {
        console.error("  FRAMER_API_KEY is required in .env.")
        rl.close()
        process.exit(1)
    }

    console.log("\n  Connecting to Framer...")
    const framer = await connect(projectUrl, framerApiKey)

    try {
        // --- Fetch Airtable sample first (need field names for managed or mapping) ---
        const tableParam = encodeURIComponent(airtableTable)
        const sampleUrl = `https://api.airtable.com/v0/${airtableBaseId}/${tableParam}?maxRecords=3`
        console.log("  Fetching Airtable table (sample for field names)...")
        const sampleRes = await fetch(sampleUrl, { headers: { Authorization: `Bearer ${airtableApiKey}` } })
        if (!sampleRes.ok) {
            console.error("  Airtable API error:", sampleRes.status, await sampleRes.text())
            rl.close()
            process.exit(1)
        }
        const sampleData = await sampleRes.json()
        const sampleRecords = sampleData.records || []
        const airtableFieldNames = sampleRecords.length > 0
            ? [...new Set(sampleRecords.flatMap((r) => Object.keys(r.fields || {})))]
            : []
        const firstRecord = sampleRecords[0] || null

        let framerCollection
        let framerFields
        const isManaged = true

        const managedList = await framer.getManagedCollections()
        if (managedList.length === 0) {
            console.log("\n  No managed collections found (plugin-created ones may not appear here when using the Server API).")
            const createAnyway = await ask("  Create a new managed collection with this script so you can sync? (y/n)", "y")
            if (!/^y|yes$/i.test(createAnyway)) {
                console.log("  Create a Framer Plugin with framer.json modes: configureManagedCollection and syncManagedCollection,")
                console.log("  add a managed collection from the CMS, then run this script again.")
                rl.close()
                process.exit(1)
            }
            const name = await ask("  Name for the new managed collection", "Airtable Sync")
            framerCollection = await framer.createManagedCollection(name)
            const fieldDefs = managedFieldsFromAirtable(airtableFieldNames, firstRecord)
            await framerCollection.setFields(fieldDefs)
            framerFields = await framerCollection.getFields()
            console.log("  Created managed collection with", framerFields.length, "fields.")
        } else {
            console.log("\n  Managed collections (created via plugin or this script):")
            managedList.forEach((c, i) => console.log(`  ${i + 1}: ${c.name} (id: ${c.id})`))
            const choice = await ask(`  Enter number (1-${managedList.length})`, "1")
            const index = Math.max(0, parseInt(choice, 10) - 1) || 0
            framerCollection = managedList[index]
            framerFields = await framerCollection.getFields()
            console.log("  Using:", framerCollection.name)
        }

        const fieldMapping = buildFieldMapping(framerFields, airtableFieldNames)
        const mappedAirtableNames = Object.keys(fieldMapping)

        console.log("\n--- Mapping (Airtable field → Framer field) ---")
        if (mappedAirtableNames.length === 0) {
            console.log("  No matching field names. Framer field names must match Airtable (case-insensitive).")
            console.log("  Airtable fields:", airtableFieldNames.join(", ") || "(none)")
            console.log("  Framer fields: ", framerFields.map((f) => f.name).join(", "))
        } else {
            mappedAirtableNames.forEach((airName) => {
                const { framerFieldId, framerFieldType } = fieldMapping[airName]
                console.log(`  "${airName}" → ${framerFieldId} (${framerFieldType})`)
            })
        }

        const slugCandidates = mappedAirtableNames.length ? mappedAirtableNames : airtableFieldNames
        const defaultSlugField = slugCandidates.find((n) => /^(name|title|slug)$/i.test(n)) || slugCandidates[0] || ""
        const slugField = await ask("  Airtable field to use for Framer slug (URL-friendly)", defaultSlugField)
        if (!slugField && !defaultSlugField) {
            console.error("  Slug field is required.")
            rl.close()
            process.exit(1)
        }
        const slugFieldFinal = slugField || defaultSlugField

        console.log("\n  Fetching all Airtable records...")
        const allRecords = await fetchAllAirtableRecords(airtableBaseId, airtableTable, airtableApiKey)
        console.log("  Found", allRecords.length, "records.")

        if (allRecords.length === 0) {
            console.log("  No records to sync.")
            rl.close()
            return
        }

        let items
        if (isManaged) {
            items = allRecords.map((rec) => {
                const fields = rec.fields || {}
                const slug = slugify(fields[slugFieldFinal] ?? rec.id)
                const fieldData = {}
                for (const [airName, { framerFieldId, framerFieldType }] of Object.entries(fieldMapping)) {
                    const entry = toFramerFieldEntry(fields[airName], framerFieldType)
                    if (entry) fieldData[framerFieldId] = entry
                }
                return { id: rec.id, slug, fieldData }
            })
            console.log("\n  Preview: first item slug =", items[0].slug, "| fields =", Object.keys(items[0].fieldData).length)
            console.log("  Managed collection: will add/update", items.length, "items (by Airtable record id).")
        } else {
            const existingItems = await framerCollection.getItems()
            const slugToFramerId = new Map()
            for (const item of existingItems) {
                if (item.slug) slugToFramerId.set(item.slug, item.id)
            }
            items = allRecords.map((rec) => {
                const fields = rec.fields || {}
                const slug = slugify(fields[slugFieldFinal] ?? rec.id)
                const fieldData = {}
                for (const [airName, { framerFieldId, framerFieldType }] of Object.entries(fieldMapping)) {
                    const entry = toFramerFieldEntry(fields[airName], framerFieldType)
                    if (entry) fieldData[framerFieldId] = entry
                }
                const existingId = slugToFramerId.get(slug)
                if (existingId) return { id: existingId, slug, fieldData }
                return { slug, fieldData }
            })
            const newCount = items.filter((i) => !i.id).length
            const updateCount = items.length - newCount
            console.log("\n  Preview: first item slug =", items[0].slug, "| fields =", Object.keys(items[0].fieldData).length)
            console.log("  Will add", newCount, "new, update", updateCount, "existing (by slug).")
        }
        const doSync = await ask("  Run sync and push these items to Framer? (y/n)", "y")
        if (!/^y|yes$/i.test(doSync)) {
            console.log("  Sync cancelled.")
            rl.close()
            return
        }

        console.log("  Calling Framer addItems (batches of", ADD_ITEMS_BATCH_SIZE, "to avoid timeout)...")
        const batches = []
        for (let i = 0; i < items.length; i += ADD_ITEMS_BATCH_SIZE) {
            batches.push(items.slice(i, i + ADD_ITEMS_BATCH_SIZE))
        }
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
        try {
            for (let b = 0; b < batches.length; b++) {
                const batch = batches[b]
                let lastErr
                for (let attempt = 1; attempt <= 2; attempt++) {
                    try {
                        await framerCollection.addItems(batch)
                        console.log("  Batch", b + 1, "/", batches.length, "–", batch.length, "items")
                        break
                    } catch (err) {
                        lastErr = err
                        if (err?.code === "TIMEOUT" && attempt === 1) {
                            console.log("  Timeout on batch", b + 1, "– retrying once...")
                            continue
                        }
                        throw err
                    }
                }
                if (b < batches.length - 1) await sleep(BATCH_DELAY_MS)
            }
            console.log("  Done. Synced", items.length, "items to", framerCollection.name + ".")
        } catch (err) {
            console.error("  Sync failed:", err?.message ?? err)
            throw err
        }

        const doPublish = await ask("  Publish and deploy to production? (y/n)", "n")
        if (/^y|yes$/i.test(doPublish)) {
            console.log("  Publishing...")
            const publishResult = await framer.publish()
            const deploymentId = publishResult?.deployment?.id
            if (!deploymentId) {
                console.error("  Publish failed: no deployment id in response.", publishResult)
            } else {
                console.log("  Deploying to production...")
                const hostnames = await framer.deploy(deploymentId)
                console.log("  Deployed. Live at:", hostnames?.length ? hostnames.join(", ") : deploymentId)
            }
        } else {
            console.log("  Skipped publish. Your changes are in the project; publish from Framer when ready.")
        }
    } finally {
        await framer.disconnect()
        rl.close()
    }
}

main().catch((err) => {
    console.error(err)
    process.exit(1)
})
