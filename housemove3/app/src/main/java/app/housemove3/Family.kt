package app.housemove3

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull

/** How it stands between this phone and the family. */
enum class Reach { FRESH, WORKING, WAITING, LOST, FULL }

/** A phone of the family: what its person calls themselves, and when it was last heard of. */
data class Member(val tag: String, val name: String, val seen: Long, val here: Boolean)

/** What is kept beside the move once it is shared. [rev] is the move it goes with; [up] are photos to send: 0 all of it, 1 the large one. */
@Serializable
private data class Kept(
    val base: String, val secret: String, val tag: String, val since: Long = 0, val rev: Long = 0, val clock: Long = 0, val seen: Long = 0,
    val cells: Map<String, Cells> = emptyMap(), val bases: Map<String, Long> = emptyMap(), val dirty: Set<String> = emptySet(), val up: Map<String, Int> = emptyMap(),
)

/** One record as it is sealed. */
@Serializable private data class Sealed1(val k: String, val c: Cells)

/**
 * Keeps this phone's move and the rest of the family's the same, through the service at the link's address. What is done
 * here goes in [Book] at once and is sent as soon as there is signal; what others did is put together with it answer by
 * answer. Used from one thread (the main one); the locking and the network run beside it.
 */
class Family(private val store: Store, private val now: () -> Long = System::currentTimeMillis) {
    private val file = File(store.dir, "family.json")
    private val book = Book()
    private val turn = Mutex()
    private var kept: Kept? by mutableStateOf(null)
    private var lock: Lock? = null
    private var net: Net? = null
    private val looking = LinkedHashSet<String>()

    var reach by mutableStateOf(Reach.WORKING)
        private set
    var lastFresh by mutableStateOf(0L)
        private set
    var members by mutableStateOf(emptyList<Member>())
        private set

    /** Something here waits to be sent, or somebody looks at a photo that has to be fetched. */
    var poke: () -> Unit = {}

    val on get() = kept != null
    val link: Link? get() = kept?.let { Link(it.base, it.secret) }

    /** How many changes and photos the family has not got yet. */
    val waiting: Int get() = kept?.let { it.dirty.size + it.up.size } ?: 0

    init {
        store.changed = { was, is_ -> note(was, is_) }
        store.wanted = { if (on && looking.add(it)) poke() }
        val k = try { if (file.exists()) MoveJson.decodeFromString<Kept>(file.readText()) else null } catch (_: Exception) { null }
        if (k != null && store.move.shared) {
            use(k)
            book.cells = k.cells; book.clock = k.clock
            if (store.move.rev >= k.rev) touch(book.write(book.flat().filterKeys(::ofMove), store.move.flat(), k.tag, now()))
            else store.adopt(settled(store.move.taking(book.flat())))
            members = members()
            save()
        } else if (store.move.shared) store.quietly { it.copy(shared = false, pool = emptyList()) }
    }

    private fun use(k: Kept) { kept = k; lock = Lock(k.secret); net = Net(k.base, lock!!) }
    private fun ofMove(k: String) = !k.startsWith("d:")
    private fun save() {
        val k = kept?.copy(cells = book.cells, clock = book.clock, rev = store.move.rev) ?: return
        kept = k
        store.keep("family.json") { MoveJson.encodeToString(k) }
    }
    private fun touch(names: Collection<String>) { if (names.isNotEmpty()) kept = kept?.let { it.copy(dirty = it.dirty + names) } }

    /** Something was done on this phone. */
    private fun note(was: Move, now_: Move) {
        val k = kept ?: return
        val names = book.write(was.flat(), now_.flat(), k.tag, now())
        val old = was.things.flatMapTo(HashSet()) { it.photos }
        val new = now_.things.flatMap { it.photos }.filter { it !in old && (store.photo(it).exists() || store.small(it).exists()) }
        if (names.isEmpty() && new.isEmpty()) return
        touch(names)
        kept = kept?.let { it.copy(up = it.up + new.associateWith { 0 }) }
        save()
        poke()
    }

    // ---- starting, joining, leaving --------------------------------------------------------------------------------

    /** Shares this phone's move: everything so far goes to the service, locked, and [link] is there to send. */
    suspend fun start(base: String, name: String) = turn.withLock {
        val lock = Lock.new()
        val net = Net(base, lock)
        net.open()
        val tag = Lock.tag()
        begin(Kept(base, lock.secret, tag), name)
        val m = store.move.copy(shared = true, tag = tag)
        store.adopt(m)
        touch(book.write(emptyMap(), store.move.flat(), tag, now()))
        kept = kept!!.copy(up = store.move.things.flatMap { it.photos }.associateWith { 0 })
        save()
        numbers(net)
        // Whoever opens the link at once finds the boxes and the rooms there; the photos follow.
        records(net)
        reach = Reach.WORKING
        poke()
    }

    /**
     * Joins the move behind [link]. Boxes already on this phone come along: their rooms are the family's rooms of the same
     * name, and one whose number the family has used gets a new number, with the old one remembered until it is written over.
     */
    suspend fun join(link: Link, name: String) = turn.withLock {
        check(!on)
        val lock = Lock(link.secret)
        val net = Net(link.base, lock)
        val theirs = Book()
        val bases = HashMap<String, Long>()
        var since = 0L
        do {
            val got = net.sync(SyncAsk(since, emptyList()))
            for ((k, r) in opened(lock, got.records)) { theirs.merge(k.k, k.c); bases[k.k] = r }
            since = got.seq
        } while (got.more)
        val tag = Lock.tag()
        begin(Kept(link.base, link.secret, tag, since, bases = bases), name)
        book.merge(theirs)
        val mine = store.move
        val family = Move().taking(book.flat())
        store.adopt(family.copy(waiting = mine.waiting, started = true, shared = true, tag = tag, copied = mine.copied, copiedThings = 0))
        numbers(net, mine.things.count { t -> family.get(t.n) != null })
        var all = store.move
        val rooms = HashMap<String, String>()
        for (r in mine.rooms) {
            val same = all.rooms.firstOrNull { plain(it.name) == plain(r.name) }
            if (same == null && mine.things.none { it.to == r.id }) continue // a room nobody uses yet
            if (same == null) all = all.withRoom(r.name)
            rooms[r.id] = (same ?: all.rooms.last()).id
        }
        for (t in mine.things.sortedBy { it.n }) {
            val taken = all.get(t.n) != null
            all = all.copy(things = all.things + t.copy(to = rooms[t.to] ?: t.to, n = if (taken) all.next() else t.n, was = if (taken) t.n else t.was))
        }
        if (mine.things.isNotEmpty()) all = all.copy(checks = all.checks + mine.checks)
        val before = store.move
        store.adopt(all)
        touch(book.write(before.flat(), store.move.flat(), tag, now()))
        kept = kept!!.copy(up = mine.things.flatMap { it.photos }.associateWith { 0 })
        save()
        reach = Reach.WORKING
        poke()
    }

    private fun Book.merge(o: Book) { for ((k, c) in o.cells) merge(k, c) }

    private fun begin(k: Kept, name: String) {
        book.cells = emptyMap(); book.clock = 0
        use(k)
        me(name)
    }

    /** This phone's own line in the list of phones. */
    private fun me(name: String?) {
        val k = kept ?: return
        val key = "d:${k.tag}"
        val was = book.flat()[key].orEmpty()
        val is_ = was + mapOf("seen" to JsonPrimitive(now())) + (name?.let { mapOf("name" to JsonPrimitive(it.trim().take(24).ifEmpty { "A phone" })) } ?: emptyMap())
        touch(book.write(mapOf(key to was), mapOf(key to is_), k.tag, now()))
        kept = kept!!.copy(seen = now())
        members = members()
    }

    private fun members(): List<Member> = book.flat().filterKeys { it.startsWith("d:") }.map { (k, a) ->
        Member(k.drop(2), (a["name"] as? JsonPrimitive)?.contentOrNull ?: "A phone", (a["seen"] as? JsonPrimitive)?.longOrNull ?: 0, k.drop(2) == kept?.tag)
    }.sortedWith(compareBy({ !it.here }, { -it.seen }))

    /**
     * Stops sharing on this phone; its boxes stay on it. With [forAll] the move is deleted from the service first, so the
     * link opens nothing any more: every phone keeps what it has.
     */
    suspend fun leave(forAll: Boolean) = turn.withLock {
        val net = net ?: return@withLock
        if (forAll) try { net.delete() } catch (e: Refused) { if (e.code != 404) throw e }
        forget()
    }
    private fun forget() {
        kept = null; lock = null; net = null; members = emptyList(); looking.clear()
        store.adopt(store.move.copy(shared = false, pool = emptyList(), spare = 0))
        store.keep("family.json") { "" }
    }

    // ---- a round --------------------------------------------------------------------------------------------------

    /**
     * Sends what waits here, takes in what waits there, and fetches photos. True when this phone and the service then hold
     * the same; false when there was no signal, and it is worth trying again later.
     */
    suspend fun round(): Boolean = turn.withLock {
        val net = net ?: return@withLock true
        if (reach != Reach.LOST) reach = if (waiting > 0) Reach.WORKING else reach
        try {
            if (now() - kept!!.seen > 3_600_000) me(null)
            if (store.move.pool.count { store.move.get(it) == null } < 4) numbers(net)
            // The small photos go first: whoever hears of a box can see into it.
            for (p in kept!!.up.filterValues { it == 0 }.keys) { send(net, p, false); kept = kept!!.let { it.copy(up = it.up + (p to 1)) } }
            records(net)
            reach = Reach.FRESH; lastFresh = now()
            missing(net)
            for (p in kept!!.up.keys) { send(net, p, true); kept = kept!!.let { it.copy(up = it.up - p) }; save() }
            for (p in looking.toList()) { fetch(net, p, true); looking -= p }
            save()
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Refused) {
            save()
            // Deleted by somebody in the family: this phone keeps its boxes and stops sending.
            if (e.code == 404 || e.code == 403) { reach = Reach.LOST; true } else { reach = if (e.code == 507) Reach.FULL else Reach.WAITING; false }
        } catch (_: IOException) {
            save()
            reach = Reach.WAITING
            false
        }
    }

    /** Asks the service for numbers no other phone will use: [more] besides the few that are always kept. */
    private suspend fun numbers(net: Net, more: Int = 0) {
        var left = more + 6
        while (left > 0) {
            val m = store.move
            val got = net.numbers(NumbersAsk(minOf(left, 50), m.things.maxOfOrNull { it.n }?.takeIf { it < 1000 } ?: 0, m.spare == 0))
            store.adopt(store.move.let { it.copy(pool = it.pool.filter { n -> it.get(n) == null } + (got.from until got.from + got.count), spare = if (it.spare == 0) got.phone else it.spare) })
            left -= got.count
        }
        save()
    }

    private suspend fun records(net: Net) {
        val lock = lock!!
        while (true) {
            val k = kept!!
            val out = k.dirty.take(200)
            val sent = out.associateWith { book.cells.getValue(it) }
            val put = withContext(Dispatchers.Default) { sent.map { (n, c) -> Put(lock.alias(n), Lock.b64(lock.seal("record ${lock.alias(n)}", MoveJson.encodeToString(Sealed1(n, c)).encodeToByteArray())), k.bases[n] ?: 0) } }
            val names = out.associateBy { lock.alias(it) }
            val got = net.sync(SyncAsk(k.since, put))
            val came = opened(lock, got.records)
            // What was sent and has not been changed again meanwhile is done.
            val took = got.took.mapNotNull { (a, seq) -> names[a]?.let { it to seq } }.toMap()
            var dirty = kept!!.dirty - took.keys.filter { book.cells[it] === sent[it] }.toSet()
            for ((s, seq) in came) dirty = if (book.merge(s.k, s.c)) dirty + s.k else dirty - s.k
            kept = kept!!.let { it.copy(since = got.seq, dirty = dirty, bases = it.bases + took + came.associate { (s, seq) -> s.k to seq }) }
            if (came.isNotEmpty()) { store.adopt(settled(store.move.taking(book.flat()))); members = members() }
            save()
            if (!got.more && (kept!!.dirty.isEmpty() || (took.isEmpty() && came.isEmpty()))) return
        }
    }

    private suspend fun opened(lock: Lock, records: List<Record>): List<Pair<Sealed1, Long>> = withContext(Dispatchers.Default) {
        records.mapNotNull { r ->
            val plain = runCatching { lock.open("record ${r.k}", Lock.unb64(r.b)) }.getOrNull() ?: return@mapNotNull null
            runCatching { MoveJson.decodeFromString<Sealed1>(plain.decodeToString()) }.getOrNull()?.takeIf { lock.alias(it.k) == r.k }?.let { it to r.seq }
        }
    }

    /** Puts right what two phones did at once: the same number on two boxes, the same colour for two rooms. */
    private fun settled(m: Move): Move {
        val tag = kept!!.tag
        fun later(a: Cell?, b: Cell?) = a != null && b != null && a.beats(b)
        var all = m
        for ((n, same) in m.things.groupBy { it.n }) if (same.size > 1) {
            val cells = same.associateWith { book.cells["t:${it.id}"]?.get("n") }
            val first = same.minWith { a, b -> if (later(cells[a], cells[b])) 1 else -1 }
            // The phone that wrote it second gives it another number; its person writes that over the old one.
            for (t in same) if (t.id != first.id && cells[t]?.by == tag) { val new = all.next(); all = all.copy(things = all.things.map { if (it.id == t.id) it.copy(n = new, was = n) else it }) }
        }
        for ((c, same) in m.rooms.groupBy { it.color }) if (same.size > 1 && m.rooms.size <= PALETTE_SIZE) {
            val cells = same.associateWith { book.cells["r:${it.id}"]?.get("color") }
            val first = same.minWith { a, b -> if (later(cells[a], cells[b])) 1 else -1 }
            for (r in same) if (r.id != first.id && cells[r]?.by == tag) { val free = (0 until PALETTE_SIZE).first { f -> all.rooms.none { it.color == f } }; all = all.copy(rooms = all.rooms.map { if (it.id == r.id) it.copy(color = free) else it }) }
        }
        touch(book.write(m.flat(), all.flat(), tag, now()))
        return all.copy(things = all.things.sortedWith(compareBy({ it.n }, { it.id })))
    }

    // ---- photos ----------------------------------------------------------------------------------------------------

    private suspend fun send(net: Net, name: String, large: Boolean) {
        val f = if (large) store.photo(name) else store.small(name)
        val as_ = "photo ${if (large) "large" else "small"} $name"
        val sealed = withContext(Dispatchers.IO) { if (f.exists()) lock!!.seal(as_, f.readBytes()) else null } ?: return
        net.putPhoto(as_, sealed)
    }

    private suspend fun fetch(net: Net, name: String, large: Boolean) {
        val f = if (large) store.photo(name) else store.small(name)
        if (f.exists()) return
        val as_ = "photo ${if (large) "large" else "small"} $name"
        val sealed = net.photo(as_) ?: return
        val ok = withContext(Dispatchers.IO) {
            val plain = lock?.open(as_, sealed) ?: return@withContext false
            val part = File(f.path + ".part"); part.writeBytes(plain); part.renameTo(f)
        }
        if (ok) store.photoArrived()
    }

    /** The small photos of boxes others packed, a few at a time. */
    private suspend fun missing(net: Net) {
        val names = store.move.things.flatMap { it.photos }.filter { !store.small(it).exists() && !store.photo(it).exists() }
        for (some in names.chunked(4)) coroutineScope { some.map { async { fetch(net, it, false) } }.awaitAll() }
    }
}
