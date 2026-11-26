// DynamoDB storage: one table, every item under pk "BOARD" with an sk of CONFIG, HERO#<person>, WEEK#<date> or SLOT#<iso>.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const PK = 'BOARD';
const withoutPk = (item) => {
  if (!item) return null;
  const { pk, ...rest } = item;
  return rest;
};

export function createStore(tableName, client = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })) {
  const conditional = async (command) => {
    try { return withoutPk((await client.send(command)).Attributes ?? {}); } catch (error) {
      if (error.name === 'ConditionalCheckFailedException') return null;
      throw error;
    }
  };
  return {
    async board() {
      const items = [];
      let ExclusiveStartKey;
      do {
        const page = await client.send(new QueryCommand({
          TableName: tableName, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': PK }, ExclusiveStartKey,
        }));
        items.push(...(page.Items ?? []).map(withoutPk));
        ExclusiveStartKey = page.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return items;
    },
    async get(sk) {
      const { Item } = await client.send(new GetCommand({ TableName: tableName, Key: { pk: PK, sk } }));
      return withoutPk(Item);
    },
    /** Writes a new item; returns null (and writes nothing) if the sk already exists. */
    async create(sk, fields) {
      const item = { ...fields, pk: PK, sk };
      const created = await conditional(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: 'attribute_not_exists(sk)' }));
      return created && withoutPk(item);
    },
    /** Sets top-level fields, creating the item if needed. */
    async merge(sk, fields) {
      const names = Object.keys(fields);
      const { Attributes } = await client.send(new UpdateCommand({
        TableName: tableName, Key: { pk: PK, sk },
        UpdateExpression: `SET ${names.map((_, index) => `#f${index} = :v${index}`).join(', ')}`,
        ExpressionAttributeNames: Object.fromEntries(names.map((name, index) => [`#f${index}`, name])),
        ExpressionAttributeValues: Object.fromEntries(names.map((name, index) => [`:v${index}`, fields[name]])),
        ReturnValues: 'ALL_NEW',
      }));
      return withoutPk(Attributes);
    },
    /** Sets only the named steps, so concurrent step changes can't overwrite each other. */
    async setSteps(sk, steps) {
      const names = Object.keys(steps);
      try {
        const { Attributes } = await client.send(new UpdateCommand({
          TableName: tableName, Key: { pk: PK, sk },
          UpdateExpression: `SET ${names.map((_, index) => `steps.#s${index} = :s${index}`).join(', ')}`,
          ExpressionAttributeNames: Object.fromEntries(names.map((name, index) => [`#s${index}`, name])),
          ExpressionAttributeValues: Object.fromEntries(names.map((name, index) => [`:s${index}`, steps[name]])),
          ReturnValues: 'ALL_NEW',
        }));
        return withoutPk(Attributes);
      } catch (error) {
        if (error.name !== 'ValidationException') throw error;
        return this.merge(sk, { steps }); // no steps map yet: create it
      }
    },
    /** Records one person's vote on an existing week or slot; null if the item doesn't exist. */
    setVote(sk, person, value) {
      return conditional(new UpdateCommand({
        TableName: tableName, Key: { pk: PK, sk },
        UpdateExpression: 'SET votes.#person = :value',
        ConditionExpression: 'attribute_exists(sk)',
        ExpressionAttributeNames: { '#person': person },
        ExpressionAttributeValues: { ':value': value },
        ReturnValues: 'ALL_NEW',
      }));
    },
  };
}
