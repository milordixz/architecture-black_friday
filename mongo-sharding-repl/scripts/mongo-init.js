function waitFor(description, check) {
    let lastError;
    for (let attempt = 0; attempt < 30; attempt++) {
        try {
            const result = check();
            if (result) {
                return result;
            }
        } catch (error) {
            lastError = error;
        }
        sleep(1000);
    }
    throw new Error(`Timed out waiting for ${description}${lastError ? `: ${lastError}` : ""}`);
}

function connectToAdmin(address, options = "") {
    return waitFor(address, () => {
        const client = new Mongo(
            `mongodb://${address}/?serverSelectionTimeoutMS=2000${options}`
        );
        const admin = client.getDB("admin");
        admin.runCommand({ping: 1});
        return admin;
    });
}

function initiateReplicaSet(name, addresses, configServer = false) {
    const admin = connectToAdmin(addresses[0], "&directConnection=true");
    const config = {
        _id: name,
        members: addresses.map((host, index) => ({_id: index, host})),
    };
    if (configServer) {
        config.configsvr = true;
    }

    try {
        admin.runCommand({replSetInitiate: config});
    } catch (error) {
        if (error.codeName !== "AlreadyInitialized") {
            throw error;
        }
    }

    const seeds = addresses.join(",");
    const replicaSet = connectToAdmin(seeds, `&replicaSet=${name}`);
    waitFor(`${name} members to be ready`, () => {
        const {members} = replicaSet.runCommand({replSetGetStatus: 1});
        return addresses.every(address => members.some(member =>
            member.name === address && (member.stateStr === "PRIMARY" || member.stateStr === "SECONDARY")
        ));
    });
    print(`${name}: ${addresses.length} member(s) ready`);
    return `${name}/${seeds}`;
}

initiateReplicaSet("configRS", ["configSrv:27019"], true);
const shard1 = initiateReplicaSet("shard1RS", ["shard1-1:27018", "shard1-2:27018", "shard1-3:27018"]);
const shard2 = initiateReplicaSet("shard2RS", ["shard2-1:27018", "shard2-2:27018", "shard2-3:27018"]);

const router = connectToAdmin("mongos:27017");
router.runCommand({addShard: shard1});
router.runCommand({addShard: shard2});
router.runCommand({enableSharding: "somedb"});
router.runCommand({
    shardCollection: "somedb.helloDoc",
    key: {_id: "hashed"},
    numInitialChunks: 2,
});

const collection = router.getSiblingDB("somedb").getCollection("helloDoc");
const seed = Array.from({length: 1000}, (_, index) => ({
    updateOne: {
        filter: {_id: `seed-${index}`},
        update: {$setOnInsert: {age: index, name: `ly${index}`}},
        upsert: true,
    },
}));
const result = collection.bulkWrite(seed, {ordered: false});
print(`somedb.helloDoc: ${collection.countDocuments({})} documents (${result.upsertedCount} inserted)`);
