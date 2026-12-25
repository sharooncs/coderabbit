package app.housemove

import app.housemove.data.*
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.Random

/**
 * The rules are applied a second time when data arrives from another phone:
 * a protected change made by someone whose role does not allow it is not
 * accepted, whatever that phone's own app let through. "Forged" here means
 * written straight into a phone's data, past its store, as a faulty or
 * tampered app would.
 */
class MergeRulesTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private var clock = 1_000L
    private var folders = 0
    private fun store() = Store(tmp.newFolder("s" + folders++)) { clock++ }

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

    private fun Store.item(id: String) = data.value.item(id)!!
    private fun Store.proposal(id: String) = data.value.proposal(id)!!

    /** Write straight into a phone's data, as its store never would. */
    private fun Store.forgeItem(id: String, f: (Item, Long) -> Item) {
        val t = now()
        update { d -> d.copy(items = d.items.map { if (it.id == id) f(it, t).copy(updatedAt = t) else it }) }
    }

    private lateinit var asha: Store // Organiser
    private lateinit var omar: Store // Organiser
    private lateinit var dee: Store // Decider
    private lateinit var hal: Store // Helper
    private lateinit var sofa: String
    private lateinit var lamp: String

    @Before
    fun aMove() {
        asha = store()
        asha.setDevice { it.copy(name = "Asha") }
        asha.setMove { it.copy(name = "Our move", setupDone = true) }
        val lounge = asha.createRoom(Home.DEST, "Lounge")
        val old = asha.createRoom(Home.ORIGIN, "Lounge").copy(mapsTo = lounge.id).also { asha.put(it) }
        sofa = asha.createItem("Sofa", old.id).id
        lamp = asha.createItem("Lamp", old.id).id
        asha.decide(sofa, Disposition.MOVE)
        asha.put(Task(id = "task", title = "Book the van"))
        asha.put(Expense(id = "cost", title = "Van", amount = 100.0, planned = true))
        omar = joined(asha, "Omar", Role.ORGANISER)
        dee = joined(asha, "Dee", Role.DECIDER)
        hal = joined(asha, "Hal", Role.HELPER)
        for (p in listOf(omar, dee, hal)) sync(asha, p)
    }

    private fun everyoneAgreesOn(itemId: String): Item {
        for (round in 1..2) for (p in listOf(omar, dee, hal)) sync(asha, p)
        val all = listOf(asha, omar, dee, hal).map { it.item(itemId) }
        assertEquals(all.joinToString("\n"), 1, all.toSet().size)
        return all[0]
    }

    // ---- forgeries ---------------------------------------------------------------

    @Test
    fun aDecidersPhoneThatForgesAnItemDecisionIsNotBelieved() {
        val me = dee.me!!.id
        // Signed with her own name, as an app that skipped the check would write it. A harmless change rides along.
        dee.forgeItem(sofa) { i, t ->
            i.copy(disposition = Disposition.SELL, price = 5.0, notes = "scuffed").let { it.copy(decisionBy = Stamp(me, t, it.decisionSum())) }
        }
        assertEquals(Disposition.SELL, dee.item(sofa).disposition)
        sync(asha, dee)
        for (phone in listOf(asha, dee)) {
            assertEquals(Disposition.MOVE, phone.item(sofa).disposition) // the decision is kept
            assertNull(phone.item(sofa).price)
            assertEquals("scuffed", phone.item(sofa).notes) // the rest is accepted
            assertEquals(asha.me!!.id, phone.item(sofa).decisionBy.by)
        }
        assertEquals(asha.item(sofa), dee.item(sofa))

        // Changed without touching the stamp, as code written before roles would.
        dee.forgeItem(sofa) { i, _ -> i.copy(disposition = Disposition.BIN) }
        // With the stamp wiped, to look like data from before roles.
        dee.forgeItem(lamp) { i, _ -> i.copy(disposition = Disposition.DONATE, decisionBy = Stamp()) }
        // The room and "it has gone" are protected the same way.
        dee.forgeItem(lamp) { i, t -> i.copy(destRoomId = null, gone = true, soldFor = 3.0).let { it.copy(roomBy = Stamp(me, t, it.roomSum()), outcomeBy = Stamp(me, t, it.outcomeSum())) } }
        // A Helper's phone gets it straight from hers, before any Organiser has seen it: it is not believed there either.
        sync(hal, dee)
        assertEquals(Disposition.MOVE, hal.item(sofa).disposition)
        assertEquals(Disposition.UNDECIDED, hal.item(lamp).disposition)
        val settledSofa = everyoneAgreesOn(sofa)
        val settledLamp = everyoneAgreesOn(lamp)
        assertEquals(Disposition.MOVE, settledSofa.disposition)
        assertEquals(Disposition.UNDECIDED, settledLamp.disposition)
        assertNotNull(settledLamp.destRoomId)
        assertFalse(settledLamp.gone)
        assertNull(settledLamp.soldFor)

        // A new item is anyone's to add, but not with a decision already on it.
        val t = hal.now()
        val mine = Item(id = "forged-new", name = "Vase", disposition = Disposition.SELL, price = 500.0, updatedAt = t)
            .let { it.copy(decisionBy = Stamp(hal.me!!.id, t, it.decisionSum())) }
        hal.update { it.copy(items = it.items + mine) }
        val vase = everyoneAgreesOn("forged-new")
        assertEquals("Vase", vase.name)
        assertEquals(Disposition.UNDECIDED, vase.disposition)
        assertNull(vase.price)

        // The real thing still works afterwards: an Organiser's decision reaches everyone.
        assertTrue(omar.decide(lamp, Disposition.STORE).ok)
        sync(asha, omar)
        assertEquals(Disposition.STORE, everyoneAgreesOn(lamp).disposition)
    }

    @Test
    fun aForgedApprovalIsNotBelieved() {
        val me = dee.me!!.id
        val p = dee.suggestDecision(lamp, Disposition.SELL, 40.0).valueOrNull()!!
        // Her phone marks it approved in her own name and applies it.
        val t = dee.now()
        dee.update { d ->
            d.copy(
                proposals = d.proposals.map { x -> if (x.id == p.id) x.copy(state = ProposalState.APPROVED, updatedAt = t).let { it.copy(decided = Stamp(me, t, it.stateSum())) } else x },
                items = d.items.map { i -> if (i.id == lamp) i.copy(disposition = Disposition.SELL, price = 40.0, updatedAt = t).let { it.copy(decisionBy = Stamp(me, t, it.decisionSum())) } else i },
            )
        }
        assertTrue(dee.data.value.mayCarryOut(dee.me, dee.item(lamp))) // her own phone was fooled
        sync(asha, dee)
        sync(hal, dee)
        for (phone in listOf(asha, dee, hal)) {
            assertEquals(ProposalState.WAITING, phone.proposal(p.id).state)
            assertEquals("", phone.proposal(p.id).decidedBy)
            assertEquals(Disposition.UNDECIDED, phone.item(lamp).disposition)
            assertFalse(phone.data.value.mayCarryOut(dee.me, phone.item(lamp)))
        }
        // Marked approved with no name at all, or in an Organiser's name but changed afterwards: still waiting.
        dee.update { d -> d.copy(proposals = d.proposals.map { if (it.id == p.id) it.copy(state = ProposalState.APPROVED, updatedAt = dee.now()) else it }) }
        sync(asha, dee)
        assertEquals(ProposalState.WAITING, asha.proposal(p.id).state)
        assertEquals(ProposalState.WAITING, dee.proposal(p.id).state)

        // Carrying out without an approval is not accepted either.
        dee.forgeItem(sofa) { i, at -> i.copy(gone = true).let { it.copy(outcomeBy = Stamp(me, at, it.outcomeSum())) } }
        sync(asha, dee)
        assertFalse(asha.item(sofa).gone)
        assertFalse(dee.item(sofa).gone)

        // A real approval of the very same suggestion then goes through everywhere.
        assertTrue(asha.approve(p.id).ok)
        assertEquals(Disposition.SELL, everyoneAgreesOn(lamp).disposition)
        for (phone in listOf(asha, omar, dee, hal)) {
            assertEquals(ProposalState.APPROVED, phone.proposal(p.id).state)
            assertEquals(asha.me!!.id, phone.proposal(p.id).decidedBy)
        }
        assertTrue(dee.carryOut(lamp, gone = true, soldFor = 35.0).ok)
        assertTrue(everyoneAgreesOn(lamp).gone)

        // What was proposed cannot be swapped after the approval: the approval was for the original.
        dee.update { d -> d.copy(proposals = d.proposals.map { if (it.id == p.id) it.copy(price = 1.0, updatedAt = dee.now()) else it }) }
        sync(asha, dee)
        assertEquals(40.0, asha.proposal(p.id).price!!, 0.0)
        assertEquals(40.0, dee.proposal(p.id).price!!, 0.0)
        assertEquals(ProposalState.APPROVED, dee.proposal(p.id).state)
    }

    @Test
    fun aForgedRoleChangeIsNotBelieved() {
        val me = dee.me!!.id
        fun forgeMe(f: (Person, Long) -> Person) {
            val t = dee.now()
            dee.update { d -> d.copy(people = d.people.map { if (it.id == me) f(it, t).copy(updatedAt = t) else it }) }
        }
        fun stillADecider() {
            sync(asha, dee)
            sync(hal, dee)
            for (phone in listOf(asha, dee, hal)) {
                assertEquals(Role.DECIDER, phone.data.value.person(me)!!.role)
                assertEquals(listOf(asha.me!!.id, omar.me!!.id).sorted(), phone.data.value.livePeople.filter { it.role == Role.ORGANISER }.map { it.id }.sorted())
            }
            assertEquals(Role.DECIDER, dee.myRole)
            assertFalse(dee.can(Action.DECIDE))
        }
        // The role simply overwritten.
        forgeMe { p, _ -> p.copy(role = Role.ORGANISER) }
        stillADecider()
        // A grant she gives herself.
        forgeMe { p, t -> p.copy(role = Role.ORGANISER, grants = p.grants + Grant(Role.ORGANISER, false, t, me)) }
        assertTrue(dee.can(Action.DECIDE)) // her own phone believes it until it next meets another
        // What she "decides" meanwhile carries her name and is thrown out with the promotion.
        dee.put(dee.item(lamp).copy(disposition = Disposition.BIN))
        assertEquals(Disposition.BIN, dee.item(lamp).disposition)
        stillADecider()
        assertEquals(Disposition.UNDECIDED, asha.item(lamp).disposition)
        assertEquals(Disposition.UNDECIDED, dee.item(lamp).disposition)
        // A grant in nobody's name, as if there had been no Organiser to ask. There was.
        forgeMe { p, t -> p.copy(role = Role.ORGANISER, grants = p.grants + Grant(Role.ORGANISER, false, t, "")) }
        stillADecider()
        // Her history wiped and rewritten: the other phones still have it.
        forgeMe { p, t -> p.copy(role = Role.ORGANISER, grants = listOf(Grant(Role.ORGANISER, false, t, ""))) }
        stillADecider()

        // She cannot add an Organiser of her own, remove one, or delete one.
        val t = dee.now()
        val friend = Person(id = "friend", name = "Friend", role = Role.ORGANISER, letter = "F", grants = listOf(Grant(Role.ORGANISER, false, t, me)), updatedAt = t)
        dee.update { d ->
            d.copy(
                people = d.people.map {
                    if (it.id == asha.me!!.id) it.copy(removed = true, deleted = true, grants = it.grants + Grant(Role.ORGANISER, true, t, me), updatedAt = t) else it
                } + friend,
            )
        }
        stillADecider()
        for (phone in listOf(asha, dee, hal)) {
            assertNull(phone.data.value.person("friend"))
            assertFalse(phone.data.value.person(asha.me!!.id)!!.removed)
        }
        assertTrue(asha.can(Action.MANAGE_PEOPLE))

        // A real promotion by an Organiser is believed, and from then on so is what she decides.
        assertTrue(omar.setRole(me, Role.ORGANISER).ok)
        sync(omar, dee)
        assertEquals(Role.ORGANISER, dee.myRole)
        assertTrue(dee.decide(lamp, Disposition.DONATE).ok)
        sync(hal, dee) // the Helper hears of the promotion and the decision together, from her
        sync(asha, hal)
        assertEquals(Disposition.DONATE, asha.item(lamp).disposition)
        assertEquals(Role.ORGANISER, asha.data.value.person(me)!!.role)
    }

    @Test
    fun forgedTasksCostsAndSettingsAreNotBelieved() {
        val h = hal.me!!.id
        val d = dee.me!!.id
        // A Helper's phone invents a task and renames the move.
        val t = hal.now()
        hal.update { x ->
            x.copy(
                tasks = x.tasks + Task(id = "sneaky", title = "Buy me lunch", updatedAt = t).let { it.copy(planBy = Stamp(h, t, it.planSum()), doneBy = Stamp(sum = it.doneSum())) } +
                    Task(id = "bare", title = "No stamp at all", updatedAt = t),
                move = x.move.copy(name = "Hal's move", labelsPrinted = 60, updatedAt = t).let { it.copy(changedBy = Stamp(h, t, it.settingsSum())) },
            )
        }
        // It ticks a task that is not Hal's, and deletes it.
        hal.update { x -> x.copy(tasks = x.tasks.map { if (it.id == "task") it.copy(done = true, deleted = true, updatedAt = hal.now()) else it }) }
        // A Decider's phone changes a cost, marks it paid and adds another.
        val t2 = dee.now()
        dee.update { x ->
            x.copy(
                expenses = x.expenses.map { e ->
                    if (e.id == "cost") e.copy(amount = 1.0, planned = false, updatedAt = t2).let { it.copy(costBy = Stamp(d, t2, it.costSum()), paidBy = Stamp(d, t2, it.paidSum())) } else e
                } + Expense(id = "pizza", title = "Pizza", amount = 30.0, updatedAt = t2).let { it.copy(costBy = Stamp(d, t2, it.costSum()), paidBy = Stamp(d, t2, it.paidSum())) },
                photos = x.photos + Photo(id = "fake-receipt", ownerId = "cost", kind = PhotoKind.RECEIPT, file = "r.jpg", by = d, createdAt = t2, updatedAt = t2),
            )
        }
        for (round in 1..2) for (p in listOf(hal, dee, omar)) sync(asha, p)
        for (phone in listOf(asha, omar, dee, hal)) {
            val x = phone.data.value
            assertEquals(listOf("Book the van"), x.liveTasks.map { it.title })
            assertNull(x.tasks.firstOrNull { it.id == "sneaky" || it.id == "bare" })
            assertFalse(x.task("task")!!.done)
            assertEquals("Our move", x.move.name)
            assertEquals(60, x.move.labelsPrinted) // counting printed labels is not a setting
        }
        for (phone in listOf(asha, omar, dee)) { // the Helper's phone is not sent costs at all
            val x = phone.data.value
            assertEquals(100.0, x.expense("cost")!!.amount, 0.0)
            assertTrue(x.expense("cost")!!.planned)
            assertNull(x.expenses.firstOrNull { it.id == "pizza" })
            assertTrue(x.photosOf("cost").isEmpty())
        }
        assertEquals(asha.data.value.tasks, dee.data.value.tasks)
        assertEquals(asha.data.value.expenses, dee.data.value.expenses)
        assertEquals(asha.data.value.move, hal.data.value.move)

        // The Helper may tick a task that is theirs, and that is believed.
        assertTrue(asha.assign("task", h).ok)
        sync(asha, hal)
        assertTrue(hal.tick("task").ok)
        sync(asha, hal)
        sync(asha, dee)
        assertTrue(asha.data.value.task("task")!!.done)
        assertTrue(dee.data.value.task("task")!!.done)
    }

    // ---- real changes, in any order ---------------------------------------------------

    @Test
    fun aRealApprovalReachesEveryoneThroughTwoAndThreePhonesInAnyOrder() {
        // Each route is a list of syncs; "approve" marks where Asha approves. However the news travels, the end is the same.
        val routes = listOf(
            // Two phones: Dee and Asha meet, Asha approves, they meet again.
            listOf("dee-asha", "approve", "asha-dee"),
            // Three phones: the suggestion travels by the Helper's phone, and so does the approval.
            listOf("dee-hal", "hal-asha", "approve", "asha-hal", "hal-dee"),
            // The suggestion goes direct, the approval comes back by way of another Organiser and the Helper.
            listOf("asha-dee", "approve", "asha-omar", "omar-hal", "hal-dee"),
            // The approval reaches the Helper before the Decider, and the Decider hears it from two phones in turn.
            listOf("dee-omar", "omar-asha", "approve", "hal-asha", "dee-hal", "dee-asha"),
            // Everyone syncs with everyone both before and after.
            listOf("dee-hal", "hal-omar", "omar-asha", "asha-dee", "approve", "omar-asha", "hal-omar", "dee-hal", "asha-dee"),
        )
        for ((n, route) in routes.withIndex()) {
            if (n > 0) aMove()
            val phones = mapOf("asha" to asha, "omar" to omar, "dee" to dee, "hal" to hal)
            val p = dee.suggestDecision(sofa, Disposition.SELL, 90.0).valueOrNull()!!
            for (step in route) {
                if (step == "approve") assertTrue("route $n", asha.approve(p.id).ok)
                else step.split("-").let { (a, b) -> sync(phones.getValue(a), phones.getValue(b)) }
            }
            // Dee has heard, and may carry it out.
            assertEquals("route $n", ProposalState.APPROVED, dee.proposal(p.id).state)
            assertEquals("route $n", Disposition.SELL, dee.item(sofa).disposition)
            assertTrue("route $n", dee.carryOut(sofa, gone = true, soldFor = 85.0).ok)
            // And once everyone has synced, every phone has the same sofa and the same suggestion.
            val item = everyoneAgreesOn(sofa)
            assertEquals("route $n", Disposition.SELL, item.disposition)
            // The price and the sale are on the hidden record, which the Helper's phone is not sent.
            for (phone in listOf(asha, omar, dee)) {
                assertEquals("route $n", 90.0, phone.data.value.priceOf(sofa)!!, 0.0)
                assertEquals("route $n", 85.0, phone.data.value.hiddenOf(sofa)!!.soldFor!!, 0.0)
            }
            assertNull("route $n", hal.data.value.hiddenOf(sofa))
            assertTrue("route $n", item.gone)
            assertEquals("route $n", asha.me!!.id, item.decisionBy.by)
            assertEquals("route $n", dee.me!!.id, item.outcomeBy.by)
            assertEquals("route $n", 1, listOf(asha, omar, dee, hal).map { it.proposal(p.id) }.toSet().size)
            assertEquals("route $n", ProposalState.APPROVED, hal.proposal(p.id).state)
            assertEquals("route $n", 1, listOf(asha, omar, dee, hal).map { it.data.value.people.toSet() }.toSet().size)
        }
    }

    @Test
    fun twoOrganisersApprovingDifferentThingsAtOnceEndUpTheSameEverywhere() {
        val first = dee.suggestDecision(sofa, Disposition.SELL, 90.0).valueOrNull()!!
        sync(asha, dee)
        sync(omar, dee)
        val dan = joined(asha, "Dan", Role.DECIDER)
        val second = dan.suggestDecision(sofa, Disposition.DONATE).valueOrNull()!!
        sync(omar, dan)
        // Asha approves Dee's on her phone while Omar, on his, declines Dee's and approves Dan's.
        assertTrue(asha.approve(first.id).ok)
        assertTrue(omar.decline(first.id, "Dan's idea is better").ok)
        assertTrue(omar.approve(second.id).ok)
        for (order in listOf(listOf(asha to omar, asha to dee, omar to dan), listOf(dan to omar, dee to asha, omar to asha))) {
            for ((a, b) in order) sync(a, b)
        }
        for (round in 1..2) for (p in listOf(omar, dee, dan, hal)) sync(asha, p)
        val phones = listOf(asha, omar, dee, dan, hal)
        assertEquals(1, phones.map { it.item(sofa) }.toSet().size)
        assertEquals(1, phones.map { it.proposal(first.id) }.toSet().size)
        assertEquals(1, phones.map { it.proposal(second.id) }.toSet().size)
        // The later decision stands, and only its Decider has the go-ahead.
        assertEquals(Disposition.DONATE, asha.item(sofa).disposition)
        assertEquals(omar.me!!.id, asha.item(sofa).decisionBy.by)
        assertFalse(asha.data.value.mayCarryOut(dee.me, asha.item(sofa)))
        assertTrue(asha.data.value.mayCarryOut(dan.me, asha.item(sofa)))
        // An Organiser's later word on a suggestion wins over an earlier one.
        assertEquals(ProposalState.DECLINED, asha.proposal(first.id).state)
        assertEquals(ProposalState.APPROVED, asha.proposal(second.id).state)
    }

    @Test
    fun whatAnOrganiserDecidedStaysAfterTheyAreDemotedButNothingTheyDoAfterwardsCounts() {
        assertTrue(omar.decide(sofa, Disposition.SELL, 70.0).ok)
        // Asha makes Omar a Helper before his phone has synced. His phone does not know yet and lets him go on.
        assertTrue(asha.setRole(omar.me!!.id, Role.HELPER).ok)
        assertTrue(omar.decide(lamp, Disposition.BIN).ok)
        assertEquals(Disposition.BIN, omar.item(lamp).disposition)
        // A phone that knows nothing of any of this hears it all at once, from Asha's phone and from his.
        sync(asha, omar)
        sync(asha, dee)
        sync(hal, omar)
        sync(asha, hal)
        for (phone in listOf(asha, omar, dee, hal)) {
            assertEquals(Role.HELPER, phone.data.value.person(omar.me!!.id)!!.role)
            assertEquals(Disposition.SELL, phone.item(sofa).disposition) // decided while he was an Organiser
            if (phone !== hal) assertEquals(70.0, phone.data.value.priceOf(sofa)!!, 0.0) // the price is not sent to Helpers
            assertEquals(Disposition.UNDECIDED, phone.item(lamp).disposition) // decided after he no longer was
        }
        assertEquals(Role.HELPER, omar.myRole)
        assertNotNull(omar.decide(lamp, Disposition.BIN).reason)
        // The same when he is removed altogether.
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        sync(asha, dee)
        assertEquals(Disposition.SELL, dee.item(sofa).disposition)
        assertEquals(omar.me!!.id, dee.item(sofa).decisionBy.by)
    }

    @Test
    fun someoneAddedByAnOrganiserWhoHadAlreadyBeenDemotedIsNotInTheMove() {
        // Asha makes Omar a Decider. Before his phone hears of it, he adds someone and their phone joins from his.
        assertTrue(asha.setRole(omar.me!!.id, Role.DECIDER).ok)
        val late = omar.addPerson("Late", Role.ORGANISER).valueOrNull()!!
        val phone = store()
        assertTrue(phone.joinAs(late.id, omar.data.value).ok)
        assertEquals(Role.ORGANISER, phone.myRole)
        phone.decide(sofa, Disposition.BIN)

        sync(asha, omar)
        for (s in listOf(asha, omar)) {
            assertNull(s.data.value.person(late.id))
            assertEquals(listOf(asha.me!!.id), s.data.value.people.filter { it.role == Role.ORGANISER }.map { it.id })
        }
        // The new phone finds out at its first sync: it is not who it thought it was, nor anyone the move knows. It goes on as
        // a Helper nobody has added yet, with the least rights, and its decision did not count.
        sync(asha, phone)
        val standIn = phone.me!!.id
        assertNotEquals(late.id, standIn)
        assertNull(phone.data.value.person(late.id))
        assertNull(asha.data.value.person(standIn))
        assertEquals(Role.HELPER, phone.myRole)
        assertFalse(phone.can(Action.DECIDE))
        assertNotNull(phone.decide(sofa, Disposition.BIN).reason)
        assertEquals(Disposition.MOVE, asha.item(sofa).disposition)
        assertEquals(Disposition.MOVE, phone.item(sofa).disposition)
        // Added properly, by someone who may, it is in.
        val real = asha.addPerson("Late", Role.HELPER).valueOrNull()!!
        assertTrue(phone.joinAs(real.id, asha.data.value).ok)
        assertEquals(real.id, phone.me!!.id)
        assertEquals(Role.HELPER, phone.myRole)
        assertNull(phone.data.value.person(standIn)) // the stand-in is not left behind
    }

    /**
     * Asha removes Omar. His phone, not knowing, makes Dee a Helper, and Dee's phone hears of that before it hears that Omar
     * had no right to by then. Her suggestion made meanwhile is out of every list while her phone takes her for a Helper,
     * but it is not lost: once her phone hears the rest, the demotion never counted, and the suggestion stands everywhere.
     */
    @Test
    fun aSuggestionIsNotLostWhenARoleChangeBySomeoneAlreadyRemovedArrivesFirst() {
        val deeId = dee.me!!.id
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.setRole(deeId, Role.HELPER).ok)
        val s = dee.suggestDecision(sofa, Disposition.SELL).valueOrNull()!!
        // Dee's phone hears of the demotion only: from Omar's phone, which does not know he was removed.
        sync(omar, dee)
        assertEquals(Role.HELPER, dee.myRole)
        assertNull(dee.data.value.proposal(s.id))
        assertNull(omar.data.value.proposal(s.id))
        // Then the rest, from Asha's phone.
        sync(asha, dee)
        for (phone in listOf(asha, dee)) {
            assertEquals(Role.DECIDER, phone.data.value.person(deeId)!!.role)
            assertEquals(ProposalState.WAITING, phone.data.value.proposal(s.id)?.state)
        }
        assertTrue(asha.data.value.waitingProposals().any { it.id == s.id })
    }

    /** Pia, a third person who runs the move, whom Asha added. Every phone has heard of her. */
    private fun pia(): Store {
        val pia = joined(asha, "Pia", Role.ORGANISER)
        for (p in listOf(omar, dee, hal)) sync(asha, p)
        return pia
    }

    /** Is this task, or this cost, in no list and no count on this phone, and found nowhere by its id? */
    private fun assertNowhere(phone: Store, id: String) {
        val d = phone.data.value
        assertNull(d.task(id))
        assertNull(d.expense(id))
        assertTrue(d.tasks.none { it.id == id } && d.expenses.none { it.id == id })
        assertEquals(d.liveTasks.size, d.progress().tasks.total)
    }

    /**
     * The same for a task and a cost. Asha removes Omar. His phone, not knowing, makes Pia a Decider. Pia, still an Organiser as far
     * as her phone knows, and rightly so, makes a task and a cost. Her phone and Omar's take her for a Decider then, and no phone
     * but theirs has the two; once the rest arrives, the demotion never counted, and both stand everywhere, ticked as she left them.
     */
    @Test
    fun aTaskAndACostAreNotLostWhenARoleChangeBySomeoneAlreadyRemovedArrivesFirst() {
        val pia = pia()
        val piaId = pia.me!!.id
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.setRole(piaId, Role.DECIDER).ok)
        assertTrue(pia.saveTask(Task(id = "tape", title = "Buy tape", assignedTo = piaId)).ok)
        assertTrue(pia.tick("tape").ok)
        assertTrue(pia.saveCost(Expense(id = "boxes", title = "Boxes", amount = 12.5, planned = true)).ok)
        // Pia's phone hears of the demotion only: from Omar's phone, which does not know he was removed.
        sync(omar, pia)
        for (phone in listOf(omar, pia)) {
            assertEquals(Role.DECIDER, phone.data.value.person(piaId)!!.role)
            assertNowhere(phone, "tape")
            assertNowhere(phone, "boxes")
        }
        // Then the rest, from Asha's phone.
        sync(asha, pia)
        sync(asha, dee)
        for (phone in listOf(asha, pia, dee)) {
            val d = phone.data.value
            assertEquals(Role.ORGANISER, d.person(piaId)!!.role)
            assertEquals("Buy tape", d.task("tape")?.title)
            assertTrue(d.task("tape")!!.done)
            assertEquals(12.5, d.expense("boxes")!!.amount, 0.0)
            assertTrue(d.expense("boxes")!!.planned)
        }
        assertEquals(asha.data.value.tasks.toSet(), pia.data.value.tasks.toSet())
        assertEquals(asha.data.value.expenses.toSet(), pia.data.value.expenses.toSet())
    }

    /** Not only a new task or cost: a change to one that was there, and a deletion, are not lost to such news either. */
    @Test
    fun aChangeToATaskAndTheDeletionOfACostAreNotLostToSuchNewsEither() {
        val pia = pia()
        val piaId = pia.me!!.id
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.setRole(piaId, Role.HELPER).ok)
        assertTrue(pia.saveTask(pia.data.value.task("task")!!.copy(title = "Book a bigger van")).ok)
        assertTrue(pia.tryDelete(pia.data.value.expense("cost")!!).ok)
        sync(omar, pia)
        // As far as these two know she could do neither, so what Asha made of both stands.
        assertEquals("Book the van", omar.data.value.task("task")!!.title)
        assertEquals("Book the van", pia.data.value.task("task")!!.title)
        assertEquals(100.0, omar.data.value.expense("cost")!!.amount, 0.0)
        sync(asha, pia)
        sync(asha, dee)
        for (phone in listOf(asha, pia, dee)) {
            assertEquals("Book a bigger van", phone.data.value.task("task")!!.title)
            assertNull(phone.data.value.expense("cost"))
        }
    }

    /** Omar is removed and let back in. A phone that hears of the first only leaves out what he made since, and does not lose it. */
    @Test
    fun aCostMadeByAnOrganiserLetBackInIsNotLostWhenOnlyTheRemovalHasBeenHeardOf() {
        val omarId = omar.me!!.id
        assertTrue(asha.removePerson(omarId).ok)
        sync(asha, dee)
        assertTrue(asha.restorePerson(omarId).ok)
        sync(asha, omar)
        assertEquals(Role.ORGANISER, omar.myRole)
        assertTrue(omar.saveCost(Expense(id = "boxes", title = "Boxes", amount = 12.5)).ok)
        // What Dee's phone knows of the people, with Omar's work: news of the removal without that of his return.
        val half = omar.data.value.copy(people = dee.data.value.people)
        val left = merge(dee.data.value, half)
        assertNull(left.expense("boxes"))
        assertEquals(12.5, merge(left, asha.data.value).expense("boxes")!!.amount, 0.0)
        assertEquals(12.5, merge(asha.data.value, left).expense("boxes")!!.amount, 0.0)
    }

    /**
     * Omar, offline, makes a task and a cost and changes Asha's cost. Asha removes him; his phone, not knowing, changes all three once
     * more, and another phone takes that in before either hears of the removal. Those last changes do not count, but what he and
     * Asha made of them rightly is not lost with them: each goes back to what it said before.
     */
    @Test
    fun whatStoodBeforeAChangeThatTurnsOutNotToCountStandsAgain() {
        assertTrue(omar.saveTask(Task(id = "tape", title = "Buy tape")).ok)
        assertTrue(omar.saveCost(Expense(id = "boxes", title = "Boxes", amount = 12.5)).ok)
        assertTrue(omar.saveCost(omar.data.value.expense("cost")!!.copy(amount = 120.0)).ok)
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.saveTask(omar.data.value.task("tape")!!.copy(title = "Buy glue")).ok)
        assertTrue(omar.saveCost(omar.data.value.expense("boxes")!!.copy(amount = 99.0)).ok)
        assertTrue(omar.tryDelete(omar.data.value.expense("cost")!!).ok)
        sync(omar, dee)
        assertEquals("Buy glue", dee.data.value.task("tape")!!.title)
        assertEquals(99.0, dee.data.value.expense("boxes")!!.amount, 0.0)
        assertNull(dee.data.value.expense("cost"))
        sync(asha, dee)
        for (phone in listOf(asha, dee)) {
            assertEquals("Buy tape", phone.data.value.task("tape")?.title)
            assertEquals(12.5, phone.data.value.expense("boxes")?.amount)
            assertEquals(120.0, phone.data.value.expense("cost")?.amount)
        }
        assertEquals(asha.data.value.taskVersions, dee.data.value.taskVersions)
        assertEquals(asha.data.value.costVersions, dee.data.value.costVersions)
    }

    /**
     * Whatever order news arrives in. Things happen one after another: four people change one task and one cost, tick and pay
     * them, change each other's roles and remove each other, each as if nobody had told them they may not, and a phone each
     * tells of one. They sync in many random orders. The end is always the same: the newest version whose author
     * was an Organiser at that time stands, or none when nobody who made one was, and the same others are kept.
     */
    @Test
    fun theNewestRightfulVersionStandsWhateverOrderTheNewsArrivesIn() {
        val who = listOf("asha", "omar", "pia", "dan")
        var stood = 0
        var newestDidNot = 0
        var backAgain = 0
        for (seed in 1L..400L) {
            val rnd = Random(seed)
            // Asha started the move and made Omar an Organiser; the other two are Organisers or Deciders.
            val grants = who.withIndex().associate { (n, p) ->
                p to arrayListOf(if (n == 0) Grant(Role.ORGANISER, at = 1) else Grant(if (n == 1) Role.ORGANISER else Role.entries[rnd.nextInt(2)], at = 1L + n, by = "asha"))
            }
            fun people() = who.map { p -> Person(p, p, grants = grants.getValue(p).toList()) }
            val start = AppData(people = people())
            val news = ArrayList<AppData>()
            for (at in 10L..24L) {
                val by = who[rnd.nextInt(4)]
                val about = who[rnd.nextInt(4)]
                val was = news.lastOrNull { it.tasks.isNotEmpty() } ?: start
                // Their phone knows what they did themselves and that they were made an Organiser, if they ever were, but of nothing that ended it.
                val theirs = start.copy(
                    people = start.people.map { p -> p.copy(grants = (p.grants + grants.getValue(p.id).filter { it.by == by || (p.id == by && it.role == Role.ORGANISER && !it.removed) }).distinct()) },
                )
                when (rnd.nextInt(6)) {
                    0, 1 -> {
                        val g = Grant(Role.entries[rnd.nextInt(3)], removed = rnd.nextInt(4) == 0, at = at, by = by)
                        grants.getValue(about) += g
                        news += theirs.copy(people = theirs.people.map { if (it.id == about) it.copy(grants = it.grants + g) else it })
                    }
                    2 -> if (was.tasks.isNotEmpty()) news += theirs.copy(
                        tasks = was.tasks.map { t -> t.copy(done = !t.done, updatedAt = at).let { it.copy(doneBy = Stamp(by, at, it.doneSum())) } },
                        expenses = was.expenses.map { e -> e.copy(planned = !e.planned, updatedAt = at).let { it.copy(paidBy = Stamp(by, at, it.paidSum())) } },
                    )
                    else -> news += theirs.copy(
                        tasks = listOf(Task(id = "t", title = "as of $at", deleted = rnd.nextInt(6) == 0, assignedTo = about, updatedAt = at).let { it.copy(planBy = Stamp(by, at, it.planSum()), doneBy = Stamp(sum = it.doneSum())) }),
                        expenses = listOf(Expense(id = "e", title = "as of $at", amount = at.toDouble(), updatedAt = at).let { it.copy(costBy = Stamp(by, at, it.costSum()), paidBy = Stamp(by, at, it.paidSum())) }),
                    )
                }
            }
            // Who had the right when, by the test's own reading of the rule.
            val book = RoleBook(people())
            val made = news.flatMap { it.tasks }.sortedBy { it.planBy.at }
            val rightful = made.lastOrNull { book.at(it.planBy.by, it.planBy.at) == Role.ORGANISER }
            if (rightful != null) stood++
            if (rightful != null && rightful.title != made.last().title) newestDidNot++

            fun said(d: AppData) = listOf(d.tasks, d.expenses, d.taskVersions, d.costVersions)
            // What each version says and who made it, without whether it was ticked or paid and when it was last changed.
            fun versions(d: AppData) = listOf(d.taskVersions, d.tasks).flatten().map { Triple(it.title, it.deleted, it.planBy) } to listOf(d.costVersions, d.expenses).flatten().map { Triple(it.title, it.amount, it.costBy) }
            fun refused(d: AppData) = d.refusedChanges().filter { it.what == "task" || it.what == "cost" }.toSet()
            val ends = (1..6).map {
                // A heap of phones, any two of which sync until one knows all; now and then one that was synced with syncs again later.
                val heap = ArrayList(news.shuffled(rnd))
                while (heap.size > 1) {
                    val x = heap.removeAt(rnd.nextInt(heap.size))
                    val y = heap[rnd.nextInt(heap.size)]
                    val both = merge(x, y)
                    assertEquals("seed $seed: the same again changes nothing", both, merge(both, y))
                    assertEquals("seed $seed: nor the other way round", said(both), said(merge(y, x)))
                    if (rightful != null && listOf(x, y).any { d -> d.taskVersions.any { v -> v.title == rightful.title } } && both.tasks.any { v -> v.title == rightful.title }) backAgain++
                    if (rnd.nextInt(3) > 0) heap.remove(y)
                    heap += both
                }
                heap.single()
            }
            for (end in ends) {
                assertEquals("seed $seed", rightful?.title, end.tasks.singleOrNull()?.title)
                assertEquals("seed $seed", rightful?.title, end.expenses.singleOrNull()?.title)
                assertEquals("seed $seed", rightful == null || rightful.deleted, end.task("t") == null)
                assertEquals("seed $seed: another order", versions(ends[0]), versions(end))
                assertEquals("seed $seed: another order", refused(ends[0]), refused(end))
            }
            // Those six phones have heard the same in another order each. Once they have synced they hold the same, ticks and times too.
            val synced = ends.reduce(::merge)
            for (end in ends) assertEquals("seed $seed: once they have synced", said(synced), said(merge(end, synced)))
        }
        // The runs are about something: often the newest change does not count, and often one that was left out stands again.
        assertTrue("$stood stood, in $newestDidNot of them not the newest, and one stood again $backAgain times", stood > 300 && newestDidNot > 50 && backAgain > 200)
    }

    /** What is left out is still a cost, or a version of one: no Helper's phone is ever sent it, and one that held some lets it go. */
    @Test
    fun theOtherVersionsOfACostAreNotSentToHelpers() {
        val pia = pia()
        assertTrue(asha.saveCost(asha.data.value.expense("cost")!!.copy(amount = 130.0)).ok)
        assertTrue(pia.saveTask(pia.data.value.task("task")!!.copy(title = "Book a bigger van")).ok)
        for (p in listOf(pia, dee, hal, omar)) sync(asha, p)
        for (phone in listOf(asha, omar, dee, pia)) {
            assertEquals(listOf(100.0), phone.data.value.costVersions.map { it.amount })
            assertEquals(listOf("Book the van"), phone.data.value.taskVersions.map { it.title })
        }
        assertTrue(hal.data.value.costVersions.isEmpty())
        assertEquals(listOf("Book the van"), hal.data.value.taskVersions.map { it.title })
        assertFalse(hal.data.value.holdsHidden(hal.me!!.id))
        // Whatever the other phone sent it, too.
        hal.mergeIn(asha.data.value)
        assertTrue(hal.data.value.costVersions.isEmpty())
        // Pia is made a Helper. Her phone keeps what it holds until an Organiser's phone has it all.
        assertTrue(asha.setRole(pia.me!!.id, Role.HELPER).ok)
        sync(asha, pia)
        assertEquals(Role.HELPER, pia.myRole)
        assertEquals(1, pia.data.value.costVersions.size)
        assertTrue(pia.data.value.holdsHidden(pia.me!!.id))
        val sent = pia.data.value
        // One it has not sent yet stays, with the cost it belongs to.
        assertEquals(sent.costVersions, sent.withoutHiddenFor("pia").keepingUnsent(sent, sent.copy(expenses = emptyList(), costVersions = emptyList()), "pia").costVersions)
        assertTrue(pia.fullSyncDone(asha.me!!.id, sent))
        assertTrue(pia.data.value.costVersions.isEmpty() && pia.data.value.expenses.isEmpty())
        assertEquals(1, asha.data.value.costVersions.size)
    }

    /** Nothing is kept where no news can matter: with one Organiser, for a forged change, and of the tasks and costs of a move a phone leaves behind. */
    @Test
    fun noOtherVersionsAreKeptWhereNoNewsCanMakeThemStand() {
        val alone = store()
        alone.saveTask(Task(id = "own", title = "Mow the lawn"))
        alone.saveCost(Expense(id = "own-cost", title = "Petrol", amount = 9.0))
        alone.saveTask(alone.data.value.task("own")!!.copy(title = "Mow both lawns"))
        assertTrue(alone.data.value.taskVersions.isEmpty())
        // It joins this move: what it planned for itself is not the move's, and stays on no phone of it.
        val lea = asha.addPerson("Lea", Role.DECIDER).valueOrNull()!!
        val offered = alone.offerFor(lea.id)
        assertTrue(alone.joinAs(lea.id, asha.data.value).ok)
        asha.mergeIn(offered)
        sync(asha, alone)
        // A Helper's phone invents a task and a Decider's a cost too: nobody ever made either of them an Organiser.
        fun forge(phone: Store, id: String) = phone.update { d ->
            val t = phone.now()
            val by = phone.me!!.id
            d.copy(
                tasks = d.tasks + Task(id = id, title = "Buy me lunch", updatedAt = t).let { it.copy(planBy = Stamp(by, t, it.planSum()), doneBy = Stamp(sum = it.doneSum())) },
                expenses = if (phone === hal) d.expenses
                else d.expenses + Expense(id = id, title = "Lunch", amount = 9.0, updatedAt = t).let { it.copy(costBy = Stamp(by, t, it.costSum()), paidBy = Stamp(sum = it.paidSum())) },
            )
        }
        forge(hal, "hals")
        forge(dee, "dees")
        for (round in 1..2) for (p in listOf(hal, dee, omar, alone)) sync(asha, p)
        for (phone in listOf(asha, omar, dee, hal, alone)) {
            for (id in listOf("own", "own-cost", "hals", "dees")) assertNowhere(phone, id)
            assertTrue(phone.data.value.taskVersions.isEmpty())
            assertTrue(phone.data.value.costVersions.isEmpty())
        }
    }

    /** A phone with an older HouseMove knows nothing of other versions and sends none. The phones that keep them lose nothing by syncing with it. */
    @Test
    fun aPhoneThatKeepsNoOtherVersionsTakesNoneAway() {
        val pia = pia()
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.setRole(pia.me!!.id, Role.DECIDER).ok)
        assertTrue(pia.saveTask(Task(id = "tape", title = "Buy tape")).ok)
        sync(omar, pia)
        assertNowhere(pia, "tape")
        fun older(d: AppData) = d.copy(taskVersions = emptyList(), costVersions = emptyList())
        pia.mergeIn(older(pia.data.value))
        pia.mergeIn(older(omar.data.value))
        sync(asha, pia)
        assertEquals("Buy tape", asha.data.value.task("tape")?.title)
    }

    /** A change noted as turned away on news that was not the whole of it is not on the Organisers' list any more once it stands. */
    @Test
    fun aChangeThatStandsAfterAllIsNoLongerListedAsRefused() {
        val pia = pia()
        assertTrue(asha.removePerson(omar.me!!.id).ok)
        assertTrue(omar.setRole(pia.me!!.id, Role.DECIDER).ok)
        assertTrue(pia.saveTask(Task(id = "tape", title = "Buy tape")).ok)
        assertTrue(pia.saveCost(Expense(id = "boxes", title = "Boxes", amount = 12.5)).ok)
        sync(omar, pia)
        assertEquals(setOf("task", "cost"), omar.data.value.refusedChanges().map { it.what }.toSet())
        // Omar's own last change never counts, and stays on the list.
        assertTrue(omar.saveTask(omar.data.value.task("task")!!.copy(title = "Cancel the van")).ok)
        sync(omar, dee)
        sync(asha, pia)
        sync(asha, dee)
        assertEquals("Buy tape", asha.data.value.task("tape")?.title)
        assertEquals("Book the van", asha.data.value.task("task")?.title)
        assertEquals(listOf("task" to "task"), asha.data.value.refusedChanges().map { it.what to it.targetId })
    }

    @Test
    fun aSecondRunOfTheSameSyncChangesNothing() {
        dee.suggestDecision(sofa, Disposition.SELL)
        omar.decide(lamp, Disposition.STORE)
        hal.ask(lamp, "Which room?")
        for (round in 1..2) for (p in listOf(omar, dee, hal)) sync(asha, p)
        val before = listOf(asha, omar, dee, hal).map { it.data.value }
        for (p in listOf(omar, dee, hal)) sync(asha, p)
        sync(dee, hal)
        sync(omar, dee)
        assertEquals(before, listOf(asha, omar, dee, hal).map { it.data.value })
        // Merging gives the same records whichever phone does it (only their order in the file can differ).
        fun records(d: AppData) = listOf(d.move, d.items.toSet(), d.tasks.toSet(), d.expenses.toSet(), d.proposals.toSet(), d.people.toSet(), d.photos.toSet(), d.activity.toSet(), d.boxes.toSet())
        assertEquals(records(merge(asha.data.value, hal.data.value)), records(merge(hal.data.value, asha.data.value)))
        assertEquals(records(asha.data.value), records(merge(asha.data.value, asha.data.value)))
    }

    /** Many phones doing allowed things in a random order, syncing at random: once all have synced they hold the same data. */
    @Test
    fun randomWorkAndRandomSyncsAlwaysConverge() {
        for (seed in 1..12) {
            if (seed > 1) aMove()
            val rnd = Random(seed.toLong())
            val phones = listOf(asha, omar, dee, hal)
            val items = listOf(sofa, lamp)
            repeat(60) {
                val p = phones[rnd.nextInt(phones.size)]
                val item = items[rnd.nextInt(items.size)]
                val d = p.data.value
                when (rnd.nextInt(12)) {
                    0 -> p.decide(item, Disposition.entries[rnd.nextInt(Disposition.entries.size)], rnd.nextInt(100).toDouble())
                    1 -> p.suggestDecision(item, Disposition.entries[rnd.nextInt(Disposition.entries.size)])
                    2 -> d.waitingProposals().firstOrNull()?.let { if (it.kind == ProposalKind.QUESTION) p.answer(it.id, Disposition.MOVE) else p.approve(it.id) }
                    3 -> d.waitingProposals().lastOrNull()?.let { p.decline(it.id, "no") }
                    4 -> p.carryOut(item, gone = rnd.nextBoolean(), listed = rnd.nextBoolean())
                    5 -> p.put(p.item(item).copy(notes = "note ${rnd.nextInt(9)}", disposition = Disposition.BIN, stage = Stage.entries[rnd.nextInt(4)]))
                    6 -> p.ask(item, "what about this")
                    7 -> p.put(Task(id = "t${rnd.nextInt(4)}", title = "Task ${rnd.nextInt(9)}", assignedTo = phones[rnd.nextInt(4)].me!!.id))
                    8 -> d.liveTasks.firstOrNull()?.let { p.tick(it.id, rnd.nextBoolean()) }
                    9 -> p.setRole(phones[rnd.nextInt(4)].me!!.id, Role.entries[rnd.nextInt(3)])
                    10 -> p.setMove { it.copy(name = "Move ${rnd.nextInt(9)}", labelsPrinted = it.labelsPrinted + 1) }
                    else -> sync(phones[rnd.nextInt(4)], phones[rnd.nextInt(4)])
                }
                if (rnd.nextInt(3) == 0) sync(phones[rnd.nextInt(4)], phones[rnd.nextInt(4)])
            }
            // Everyone meets everyone, twice round.
            for (round in 1..3) for (a in phones) for (b in phones) if (a !== b) sync(a, b)
            // A Helper's phone is not sent costs; everything else must be identical.
            fun view(s: Store) = s.data.value.let { d -> listOf(d.move, d.items.toSet(), d.tasks.toSet(), d.proposals.toSet(), d.people.toSet(), d.rooms.toSet(), d.activity.toSet()) }
            val views = phones.map { view(it) }
            for (v in views) assertEquals("seed $seed", views[0], v)
        }
    }

    // ---- merging the same again (an update file opened twice) -------------------------------------

    private val founder = Person("asha", "Asha", grants = listOf(Grant(Role.ORGANISER, at = 1)))

    /**
     * Two phones each changed the lamp at the same moment: on one it was loaded earlier, on the other someone wrote a
     * note and it was put back later. Which copy is the newer for the rest of the record must not hang on where it is,
     * which the merge takes from the newer stamp whichever copy that is: merging the result with the same copy again
     * would then choose the other one.
     */
    @Test
    fun mergingTheSameCopyAgainChangesNothingWhenTwoCopiesHaveTheSameTime() {
        val lamp = Item(id = "lamp", name = "Lamp", updatedAt = 50)
        val loaded = lamp.copy(stage = Stage.LOADED).let { it.copy(whereBy = Stamp("asha", 40, it.whereSum())) }
        val noted = lamp.copy(notes = "The shade is loose").let { it.copy(whereBy = Stamp("asha", 45, it.whereSum())) }
        val a = AppData(people = listOf(founder), items = listOf(loaded))
        val b = AppData(people = listOf(founder), items = listOf(noted))
        val once = merge(a, b)
        assertEquals(Stage.AT_ORIGIN, once.items.single().stage) // put back later
        assertEquals(once, merge(once, b))
        assertEquals(once, merge(once, a))
        assertEquals(once.items, merge(b, a).items)
    }

    /**
     * The lamp was deleted on one phone at the same moment as a note was written on it on another. A deletion that stands
     * beats the change. One that does not stand is undone, and the lamp comes back the same however often it is merged.
     */
    @Test
    fun aDeletionAtTheSameMomentAsAChangeWinsWhenItStandsAndMergingAgainChangesNothingWhenItDoesNot() {
        val hal = Person("hal", "Hal", grants = listOf(Grant(Role.HELPER, at = 2, by = "asha")))
        val lamp = Item(id = "lamp", name = "Lamp", createdBy = "asha", updatedAt = 50)
        val noted = AppData(people = listOf(founder, hal), items = listOf(lamp.copy(notes = "The shade is loose")))
        fun deletedBy(who: String) = AppData(people = listOf(founder, hal), items = listOf(lamp.copy(deleted = true, deletedBy = Stamp(who, 50, deletedSum()))))
        // Asha may delete it.
        assertTrue(merge(deletedBy("asha"), noted).items.single().deleted)
        assertTrue(merge(noted, deletedBy("asha")).items.single().deleted)
        // Hal may not: someone else added it.
        val once = merge(deletedBy("hal"), noted)
        assertFalse(once.items.single().deleted)
        assertEquals(once, merge(once, noted))
        assertEquals(once, merge(once, deletedBy("hal")))
        assertEquals(once.items, merge(noted, deletedBy("hal")).items)
    }

    /**
     * Rex was let in and then removed, and his phone, not knowing, loaded a box. The lamp was put in that box on another
     * phone. Things in a container take its place and its stamp, so the lamp now carries Rex's move too: the merge that
     * put it there turns that away for the lamp as well as for the box, as any later merge would, and merging the same
     * again changes nothing, not even the list of refused changes.
     */
    @Test
    fun mergingTheSameCopyAgainNotesNoRefusedChangeItHadNotNotedTheFirstTime() {
        val rex = Person("rex", "Rex", grants = listOf(Grant(Role.HELPER, at = 2, by = "asha"), Grant(Role.HELPER, removed = true, at = 3, by = "asha")))
        val box = Box(id = "box", label = "L001", stage = Stage.LOADED, updatedAt = 20).let { it.copy(whereBy = Stamp("rex", 20, it.whereSum())) }
        val a = AppData(people = listOf(founder, rex), items = listOf(Item(id = "lamp", name = "Lamp", boxId = "box", updatedAt = 30)))
        val b = AppData(people = listOf(founder, rex), items = listOf(Item(id = "lamp", name = "Lamp", updatedAt = 10)), boxes = listOf(box))
        val once = merge(a, b)
        assertEquals(Stage.LOADED, once.item("lamp")!!.stage)
        assertEquals(setOf("box", "lamp"), once.refused.map { it.targetId }.toSet())
        assertEquals(once, merge(once, b))
        assertEquals(once, merge(once, a))
    }
}
