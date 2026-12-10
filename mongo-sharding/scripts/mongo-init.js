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

function connectToAdmin(address, directConnection = false) {
    return waitFor(address, () => {
        const client = new Mongo(
            `mongodb://${address}/?directConnection=${directConnection}&serverSelectionTimeoutMS=2000`
        );
        const admin = client.getDB("admin");
        admin.runCommand({ping: 1});
        return admin;
    });
}

function initiateReplicaSet(name, address, configServer = false) {
    const admin = connectToAdmin(address, true);
    const config = {
        _id: name,
        members: [{_id: 0, host: address}],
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

    waitFor(`${name} PRIMARY`, () => admin.runCommand({hello: 1}).isWritablePrimary);
    print(`${name}: ready`);
}

initiateReplicaSet("configRS", "configSrv:27019", true);
initiateReplicaSet("shard1RS", "shard1-1:27018");
initiateReplicaSet("shard2RS", "shard2-1:27018");

const router = connectToAdmin("mongos:27017");
router.runCommand({addShard: "shard1RS/shard1-1:27018"});
router.runCommand({addShard: "shard2RS/shard2-1:27018"});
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
