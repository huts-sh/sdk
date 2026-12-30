import {test, expect} from "bun:test"
import {shouldPublish} from "./versions.ts"

const npm = {name:"huts.sh", versions:{"0.0.0-stage":{}, "0.17.0-alpha.2":{}}}
const pypi = {info:{name:"huts"}, releases:{"0.17.0a2":[]}}

test("a push with published versions skips both uploads", () => {
  expect(shouldPublish("npm","0.17.0-alpha.2",npm)).toBe(false)
  expect(shouldPublish("pypi","0.17.0a2",pypi)).toBe(false)
})

test("independent version bumps and partial release retries", () => {
  expect(shouldPublish("npm","0.17.0-alpha.3",npm)).toBe(true)
  expect(shouldPublish("pypi","0.17.0a3",pypi)).toBe(true)
  expect(shouldPublish("npm","0.17.0-alpha.3",{...npm,versions:{"0.17.0-alpha.3":{}}})).toBe(false)
  expect(shouldPublish("pypi","0.17.0a3",{...pypi,releases:{"0.17.0a3":[]}})).toBe(false)
})

test("numeric prerelease ordering and stable transitions", () => {
  expect(shouldPublish("pypi","0.17.0a10",pypi)).toBe(true)
  expect(shouldPublish("pypi","0.17.0rc1",pypi)).toBe(true)
  expect(shouldPublish("npm","0.17.0",npm)).toBe(true)
  expect(() => shouldPublish("npm","0.17.0-alpha.1",npm)).toThrow()
  expect(() => shouldPublish("pypi","0.17.0a1",pypi)).toThrow()
})

test("reject unexpected packages and missing or unsupported history", () => {
  expect(() => shouldPublish("npm","0.17.0",pypi)).toThrow()
  expect(() => shouldPublish("pypi","0.17.0",{info:pypi.info,releases:{}})).toThrow()
  expect(() => shouldPublish("npm","0.17.0",{name:npm.name,versions:{"unknown":{}}})).toThrow()
  expect(() => shouldPublish("pypi","0.17.0",{})).toThrow()
})
