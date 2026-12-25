package app.housemove

import app.housemove.data.*
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/**
 * A phone that turns out to be nobody in its move gives itself a stand-in: a person no Organiser has added. The move's rules
 * leave such a person out ([Roles]), at every merge and whenever the data is read from disk. So the phone puts it back, the
 * same one each time: what the phone holds in memory is what it loads, and it never makes itself an Organiser.
 */
class StandInTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private var clock = 1_000L
    private val folders = HashMap<Store, File>()
    private fun store(dir: File = tmp.newFolder()): Store = Store(dir) { clock++ }.also { folders[it] = dir }

    /** The app is started again: the phone loads what it had in memory. */
    private fun again(s: Store): Store {
        val data = s.data.value
        val device = s.device.value
        s.close()
        return store(folders.getValue(s)).also {
            assertEquals(device, it.device.value)
            assertEquals(data, it.data.value)
        }
    }

    private fun joined(host: Store, name: String, role: Role): Store {
        val p = host.addPerson(name, role).valueOrNull()!!
        val phone = store()
        assertTrue(phone.joinAs(p.id, host.data.value).ok)
        host.mergeIn(phone.data.value)
        return phone
    }

    /** What a sync does to the data, both ways: each phone is sent what its person's role is sent. */
    private fun sync(a: Store, b: Store) {
        val merged = a.mergeIn(b.data.value.sentTo(a.myRole, a.me?.id))
        b.mergeIn(merged.sentTo(b.myRole, b.me?.id))
    }

    private lateinit var asha: Store // Organiser
    private lateinit var omar: Store // an Organiser until Asha makes him a Decider, which his phone has not heard

    @Before
    fun aMove() {
        asha = store()
        asha.setDevice { it.copy(name = "Asha") }
        asha.setMove { it.copy(name = "Our move", setupDone = true) }
        omar = joined(asha, "Omar", Role.ORGANISER)
        sync(asha, omar)
        assertTrue(asha.setRole(omar.me!!.id, Role.DECIDER).ok)
    }

    @Test
    fun aPhoneWhosePersonNeverCountedStaysTheSameStandInAtEverySyncAndStart() {
        // Omar's phone adds Late, who joins from it, when he no longer has the right to.
        val late = omar.addPerson("Late", Role.ORGANISER).valueOrNull()!!
        var phone = store()
        assertTrue(phone.joinAs(late.id, omar.data.value).ok)
        sync(asha, phone)
        val standIn = phone.me!!.id
        assertNotEquals(late.id, standIn)
        phone = again(phone)
        repeat(3) {
            asha.createItem("Lamp $it", null)
            phone.createItem("Chair $it", null)
            sync(asha, phone)
            assertEquals(standIn, phone.me!!.id)
            assertEquals(Role.HELPER, phone.myRole)
            assertEquals(1, phone.data.value.people.count { p -> phone.data.value.roles().now(p.id) == null })
            assertNull(asha.data.value.person(standIn))
            phone = again(phone)
            assertEquals(standIn, phone.me!!.id)
        }
        // What it did is all in its own name, not in that of a person per sync, and an Organiser can let it in as who it is.
        assertEquals(setOf(standIn), phone.data.value.liveItems.filter { it.name.startsWith("Chair") }.map { it.createdBy }.toSet())
        assertTrue(asha.letIn(phone.me!!).ok)
        sync(asha, phone)
        assertEquals(standIn, phone.me!!.id)
        assertEquals(Role.HELPER to false, asha.data.value.roles().now(standIn))
        again(phone)
    }

    @Test
    fun hearingFromARemovedPhoneThatItsOwnPersonNeverCountedLeavesTheSameStandInToo() {
        val late = omar.addPerson("Late", Role.HELPER).valueOrNull()!!
        var phone = store()
        assertTrue(phone.joinAs(late.id, omar.data.value).ok)
        // Omar's own record, as his phone tells it when it is turned away, says he was no Organiser by then.
        val omarNow = asha.data.value.person(omar.me!!.id)!!
        phone.hearAbout(omarNow)
        val standIn = phone.me!!.id
        assertNotEquals(late.id, standIn)
        phone = again(phone)
        val dee = joined(asha, "Dee", Role.HELPER).me!!
        sync(asha, phone)
        assertTrue(asha.removePerson(dee.id).ok)
        phone.hearAbout(asha.data.value.person(dee.id))
        assertEquals(standIn, phone.me!!.id)
        again(phone)
    }

    @Test
    fun aPhoneThatJoinsAsSomeoneItKnowsWasNeverRightlyAddedIsNotLeftAsNobody() {
        val late = omar.addPerson("Late", Role.HELPER).valueOrNull()!!
        var phone = store()
        assertTrue(phone.joinAs(late.id, omar.data.value).ok)
        sync(asha, phone) // it now knows Omar is no Organiser
        val next = omar.addPerson("Late again", Role.HELPER).valueOrNull()!!
        phone.joinAs(next.id, omar.data.value)
        assertNull(phone.data.value.person(next.id))
        assertNotNull(phone.me)
        assertEquals(Role.HELPER, phone.myRole)
        again(phone)
    }

    /** As 2.7 left a phone that restored such a backup: a person of its own making on disk, an Organiser by its own say-so. */
    @Test
    fun aStandInSavedAsAnOrganiserLoadsAsAHelperWithTheSameId() {
        val dir = tmp.newFolder()
        dir.resolve("data.json").writeText(
            """{"version":5,"move":{"name":"Trying it out","setupDone":true,"updatedAt":90},
            "people":[{"id":"hana","name":"Hana","role":"HELPER","removed":true,"letter":"A","joinedAt":10,"updatedAt":30,
                       "grants":[{"role":"ORGANISER","at":10,"phone":"p1"},{"role":"HELPER","at":20,"by":"hana","phone":"p1"},{"role":"HELPER","removed":true,"at":30,"phone":"p1"}]},
                      {"id":"made-up","name":"New","role":"ORGANISER","letter":"B","joinedAt":5000000,"updatedAt":5000000,"grants":[{"role":"ORGANISER","at":5000000,"phone":"p2"}]}]}""",
        )
        dir.resolve("device.json").writeText("""{"name":"New","letter":"B","personId":"made-up"}""")
        var s = store(dir)
        assertEquals("made-up", s.me!!.id)
        assertEquals(Role.HELPER, s.me!!.role)
        assertFalse(s.data.value.hasOrganiser())
        assertFalse(s.device.value.helper) // it goes on showing everything
        // A change made now is later than everything it holds, its own stand-in included.
        assertTrue(s.now() > 5_000_000)
        s = again(s)
        assertEquals("made-up", s.me!!.id)
    }

    @Test
    fun nobodyIsLetInByAPhoneOfAMoveWithNoOrganiser() {
        val alone = store()
        alone.setDevice { it.copy(name = "Hana", helper = true) }
        val before = alone.data.value
        assertEquals(Store.NOBODY_TO_ADD, alone.letIn(Person(id = "x", name = "X", grants = listOf(Grant(Role.HELPER, at = clock, phone = "px")))).reason)
        assertEquals(before, alone.data.value)
        again(alone)
    }

    @Test
    fun theSwitchForHelperModeBringsBackOnlyTheMovesFounderAndOnlyWhenNobodyRunsIt() {
        // Alone, she took herself out of her own move: with the switch she is its Organiser again.
        val hana = store()
        hana.setDevice { it.copy(name = "Hana", helper = true) }
        assertTrue(hana.removePerson(hana.me!!.id).ok)
        hana.setDevice { it.copy(helper = false) }
        assertEquals(Role.ORGANISER, hana.myRole)
        assertFalse(hana.me!!.removed)
        assertFalse(hana.device.value.helper)
        again(hana)

        // Removed from a move someone else runs, the switch does nothing, in memory or on disk.
        val hal = joined(asha, "Hal", Role.HELPER)
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(asha.removePerson(hal.me!!.id).ok)
        hal.mergeIn(asha.data.value)
        assertTrue(hal.me!!.removed)
        hal.setDevice { it.copy(helper = false) }
        assertTrue(hal.me!!.removed)
        assertEquals(Role.HELPER, hal.me!!.role)
        assertTrue(hal.device.value.helper)
        assertFalse(hal.can(Action.ERASE))
        again(hal)
    }

    /** With no Organiser only what is granted to the founder counts: anything else would last until the app starts again. */
    @Test
    fun rolesAreNotChangedInAMoveWithNoOrganiserUnlessItWouldLast() {
        // Hana took Dee out of the move, and then switched helper mode on.
        val hana = store()
        hana.setDevice { it.copy(name = "Hana") }
        val dee = joined(hana, "Dee", Role.HELPER)
        assertTrue(hana.removePerson(dee.me!!.id).ok)
        hana.setDevice { it.copy(helper = true) }
        assertFalse(hana.data.value.hasOrganiser())
        assertEquals(Store.NOBODY_TO_ADD, hana.restorePerson(dee.me!!.id).reason)
        assertTrue(hana.data.value.person(dee.me!!.id)!!.removed)
        // She takes herself out and comes back: that lasts.
        assertTrue(hana.removePerson(hana.me!!.id).ok)
        val gone = again(hana)
        assertTrue(gone.restorePerson(gone.me!!.id).ok)
        val back = again(gone)
        assertFalse(back.me!!.removed)

        // On Dee's phone, which has heard all that, she cannot make herself anything; nor can a stand-in.
        dee.mergeIn(back.data.value)
        assertFalse(dee.data.value.hasOrganiser())
        assertEquals(Store.NOT_ITS_FOUNDER, dee.restorePerson(dee.me!!.id).reason)
        val other = store()
        other.replaceAll(back.data.value)
        for (role in listOf(Role.ORGANISER, Role.DECIDER)) assertEquals(Store.NOT_ITS_FOUNDER, other.setRole(other.me!!.id, role).reason)
        assertEquals(Store.NOT_ITS_FOUNDER, other.removePerson(other.me!!.id).reason)
        assertEquals(Store.NOT_ITS_FOUNDER, other.thank(other.me!!.id).reason)
        assertFalse(other.data.value.hasOrganiser())
        again(dee)
    }

    /** The screens ask [can] with the phone's settings, the Store's actions ask [refusal] about its person: one answer. */
    @Test
    fun theScreensOfferWhatTheStoreAllows() {
        val hana = Person(id = "hana", role = Role.HELPER, grants = listOf(Grant(Role.HELPER)))
        val organiser = Person(id = "asha", role = Role.ORGANISER, grants = listOf(Grant(Role.ORGANISER)))
        for (others in listOf(emptyList(), listOf(hana), listOf(organiser))) for (role in Role.entries) for (removed in listOf(false, true)) for (helper in listOf(false, true)) {
            val d = AppData(people = others + Person(id = "me", role = role, removed = removed))
            for (who in listOf("me", "gone", "")) for (a in Action.entries) {
                val dev = DeviceInfo(personId = who, helper = helper)
                assertEquals("$a as $who, $role, removed $removed, among ${others.map { it.id }}", d.refusal(d.me(dev), a) == null, d.can(dev, a))
            }
        }
        val alone = AppData(people = listOf(hana.copy(removed = true)))
        assertTrue(alone.can(DeviceInfo(personId = "hana"), Action.ERASE))
        val run = AppData(people = listOf(organiser, hana.copy(removed = true)))
        for (a in Action.entries) assertEquals(a.name, a == Action.WORK || a == Action.ASK, run.can(DeviceInfo(personId = "hana"), a))
    }
}
